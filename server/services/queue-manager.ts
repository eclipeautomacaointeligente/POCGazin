import { Queue, Worker, QueueEvents } from 'bullmq';
import IORedis from 'ioredis';
import { SendMessageRequest } from '@shared/schema';

// Check if Redis is available
let redisAvailable = false;
let redisConnection: IORedis | null = null;

try {
  redisConnection = new IORedis({
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379'),
    maxRetriesPerRequest: null,
    lazyConnect: true,
    retryStrategy: () => null, // Don't retry if connection fails
  });

  // Test connection
  redisConnection.on('connect', () => {
    redisAvailable = true;
    console.log('[QueueManager] Redis connected successfully');
  });

  redisConnection.on('error', (error) => {
    redisAvailable = false;
    console.warn('[QueueManager] Redis not available, using synchronous processing:', error.message);
  });

  // Try to connect
  redisConnection.connect().catch(() => {
    console.warn('[QueueManager] Redis not available, falling back to synchronous processing');
    redisAvailable = false;
  });
} catch (error) {
  console.warn('[QueueManager] Redis initialization failed, using synchronous processing');
  redisAvailable = false;
}

// Job data structure for message sending
interface MessageJob {
  departmentId: string;
  departmentName: string;
  channelId: string;
  messageData: SendMessageRequest;
  messageId: string;
}

// Queue manager class to handle department-specific queues
export class QueueManager {
  private queues: Map<string, Queue<MessageJob>> = new Map();
  private workers: Map<string, Worker<MessageJob>> = new Map();
  private queueEvents: Map<string, QueueEvents> = new Map();
  private processors: Map<string, (job: MessageJob) => Promise<void>> = new Map();

  /**
   * Get or create a queue for a specific department
   * Each department has its own queue to prevent blocking
   * Returns null if Redis is not available
   */
  getQueue(departmentId: string, departmentName: string): Queue<MessageJob> | null {
    if (!redisAvailable || !redisConnection) {
      return null;
    }

    const queueName = `queue_${departmentName.toLowerCase().replace(/\s+/g, '_')}`;
    
    if (!this.queues.has(departmentId)) {
      const queue = new Queue<MessageJob>(queueName, {
        connection: redisConnection,
        defaultJobOptions: {
          attempts: 3, // retry up to 3 times
          backoff: {
            type: 'exponential',
            delay: 2000, // start with 2 second delay
          },
          removeOnComplete: {
            age: 86400, // keep completed jobs for 24 hours
            count: 1000, // keep max 1000 completed jobs
          },
          removeOnFail: {
            age: 604800, // keep failed jobs for 7 days for debugging
          },
        },
      });

      this.queues.set(departmentId, queue);
      console.log(`[QueueManager] Created queue: ${queueName} for department ${departmentId}`);
    }

    return this.queues.get(departmentId)!;
  }

  /**
   * Create a worker for a specific department queue
   * Workers process jobs asynchronously
   * If Redis is not available, registers processor for synchronous execution
   */
  createWorker(
    departmentId: string,
    departmentName: string,
    processor: (job: MessageJob) => Promise<void>
  ): Worker<MessageJob> | null {
    // Always store the processor for potential synchronous execution
    this.processors.set(departmentId, processor);

    // If Redis is not available, skip worker creation
    if (!redisAvailable || !redisConnection) {
      console.log(`[QueueManager] Registered processor for ${departmentName} (sync mode)`);
      return null;
    }

    const queueName = `queue_${departmentName.toLowerCase().replace(/\s+/g, '_')}`;

    if (!this.workers.has(departmentId)) {
      const worker = new Worker<MessageJob>(
        queueName,
        async (job) => {
          console.log(`[Worker ${queueName}] Processing job ${job.id} for message ${job.data.messageId}`);
          try {
            await processor(job.data);
            console.log(`[Worker ${queueName}] Job ${job.id} completed successfully`);
          } catch (error) {
            console.error(`[Worker ${queueName}] Job ${job.id} failed:`, error);
            throw error; // Let BullMQ handle retries
          }
        },
        {
          connection: redisConnection,
          concurrency: 5, // process up to 5 jobs concurrently per department
        }
      );

      // Listen to worker events
      worker.on('completed', (job) => {
        console.log(`[Worker ${queueName}] Job ${job.id} completed`);
      });

      worker.on('failed', (job, err) => {
        console.error(`[Worker ${queueName}] Job ${job?.id} failed:`, err.message);
      });

      this.workers.set(departmentId, worker);
      console.log(`[QueueManager] Created worker for queue: ${queueName}`);
    }

    return this.workers.get(departmentId)!;
  }

  /**
   * Add a message to the department's queue
   * If Redis is not available, processes synchronously
   */
  async enqueueMessage(
    departmentId: string,
    departmentName: string,
    channelId: string,
    messageData: SendMessageRequest,
    messageId: string
  ): Promise<string> {
    const jobData: MessageJob = {
      departmentId,
      departmentName,
      channelId,
      messageData,
      messageId,
    };

    // If Redis is available, use queue
    if (redisAvailable) {
      const queue = this.getQueue(departmentId, departmentName);
      
      if (queue) {
        const job = await queue.add(
          'send-message',
          jobData,
          {
            // Priority: higher priority for 2FA and critical messages
            priority: messageData.type === 'template' && messageData.templateName?.includes('2fa') ? 1 : 10,
          }
        );

        console.log(`[QueueManager] Enqueued job ${job.id} for department ${departmentName} (message ${messageId})`);
        return job.id!;
      }
    }

    // Fallback: process synchronously
    console.log(`[QueueManager] Processing synchronously (no Redis): message ${messageId}`);
    const processor = this.processors.get(departmentId);
    
    if (processor) {
      // Process in background (don't await)
      setImmediate(async () => {
        try {
          await processor(jobData);
        } catch (error) {
          console.error(`[QueueManager] Sync processing failed for message ${messageId}:`, error);
        }
      });
    }

    return `sync_${messageId}`;
  }

  /**
   * Get queue metrics for monitoring
   */
  async getQueueMetrics(departmentId: string) {
    const queue = this.queues.get(departmentId);
    if (!queue) {
      return null;
    }

    const [waiting, active, completed, failed, delayed] = await Promise.all([
      queue.getWaitingCount(),
      queue.getActiveCount(),
      queue.getCompletedCount(),
      queue.getFailedCount(),
      queue.getDelayedCount(),
    ]);

    return {
      waiting,
      active,
      completed,
      failed,
      delayed,
      total: waiting + active + completed + failed + delayed,
    };
  }

  /**
   * Pause a department's queue (useful for budget control)
   */
  async pauseQueue(departmentId: string): Promise<void> {
    const queue = this.queues.get(departmentId);
    if (queue) {
      await queue.pause();
      console.log(`[QueueManager] Paused queue for department ${departmentId}`);
    }
  }

  /**
   * Resume a department's queue
   */
  async resumeQueue(departmentId: string): Promise<void> {
    const queue = this.queues.get(departmentId);
    if (queue) {
      await queue.resume();
      console.log(`[QueueManager] Resumed queue for department ${departmentId}`);
    }
  }

  /**
   * Clean up all queues and workers on shutdown
   */
  async shutdown(): Promise<void> {
    console.log('[QueueManager] Shutting down queues and workers...');
    
    if (!redisAvailable) {
      console.log('[QueueManager] No Redis connections to close (sync mode)');
      return;
    }
    
    // Close all workers
    for (const [departmentId, worker] of this.workers) {
      await worker.close();
      console.log(`[QueueManager] Closed worker for department ${departmentId}`);
    }

    // Close all queues
    for (const [departmentId, queue] of this.queues) {
      await queue.close();
      console.log(`[QueueManager] Closed queue for department ${departmentId}`);
    }

    // Close all queue events
    for (const [departmentId, queueEvents] of this.queueEvents) {
      await queueEvents.close();
      console.log(`[QueueManager] Closed queue events for department ${departmentId}`);
    }

    if (redisConnection) {
      await redisConnection.quit();
      console.log('[QueueManager] Redis connection closed');
    }
  }
}

// Singleton instance
export const queueManager = new QueueManager();

// Graceful shutdown
process.on('SIGTERM', async () => {
  await queueManager.shutdown();
  process.exit(0);
});

process.on('SIGINT', async () => {
  await queueManager.shutdown();
  process.exit(0);
});
