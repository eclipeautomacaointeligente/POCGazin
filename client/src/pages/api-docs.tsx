import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Code, Send, Key, Database, Webhook, MessageSquare } from 'lucide-react';

export default function ApiDocs() {
  const [apiKey, setApiKey] = useState('');
  const [response, setResponse] = useState('');
  const [loading, setLoading] = useState(false);

  const makeRequest = async (endpoint: string, method: string, body?: any) => {
    setLoading(true);
    try {
      const headers: any = {
        'Content-Type': 'application/json',
      };

      if (apiKey && !endpoint.includes('/admin/')) {
        headers['X-Nexus-Token'] = apiKey;
      }

      const res = await fetch(endpoint, {
        method,
        headers,
        ...(body && { body: JSON.stringify(body) }),
      });

      const data = await res.json();
      setResponse(JSON.stringify(data, null, 2));
    } catch (error) {
      setResponse(`Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background p-8">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header */}
        <div className="space-y-2">
          <h1 className="text-4xl font-bold tracking-tight">NexusCore Enterprise Gateway</h1>
          <p className="text-lg text-muted-foreground">
            API Documentation & Testing Interface
          </p>
        </div>

        {/* API Key Input */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Key className="w-5 h-5" />
              Authentication
            </CardTitle>
            <CardDescription>
              Enter your department API key to test authenticated endpoints
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex gap-2">
              <Input
                type="password"
                placeholder="sk_department_..."
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                className="font-mono text-sm"
                data-testid="input-api-key"
              />
              <Button 
                variant="outline" 
                onClick={() => setApiKey('')}
                data-testid="button-clear-key"
              >
                Clear
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* API Endpoints Tabs */}
        <Tabs defaultValue="admin" className="w-full">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="admin" data-testid="tab-admin">
              <Database className="w-4 h-4 mr-2" />
              Admin
            </TabsTrigger>
            <TabsTrigger value="channels" data-testid="tab-channels">
              <MessageSquare className="w-4 h-4 mr-2" />
              Channels
            </TabsTrigger>
            <TabsTrigger value="messages" data-testid="tab-messages">
              <Send className="w-4 h-4 mr-2" />
              Messages
            </TabsTrigger>
            <TabsTrigger value="webhooks" data-testid="tab-webhooks">
              <Webhook className="w-4 h-4 mr-2" />
              Webhooks
            </TabsTrigger>
          </TabsList>

          {/* Admin Tab */}
          <TabsContent value="admin" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Create Department</CardTitle>
                <CardDescription>
                  POST /api/v1/admin/departments - Creates a new department with auto-generated API key
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Request Body (JSON)</label>
                  <Textarea
                    className="font-mono text-sm"
                    rows={6}
                    defaultValue={JSON.stringify({
                      name: "Financeiro",
                      monthlyBudgetLimit: 100000,
                      isActive: 1
                    }, null, 2)}
                    id="create-dept-body"
                    data-testid="textarea-create-dept"
                  />
                </div>
                <Button
                  onClick={() => {
                    const body = JSON.parse((document.getElementById('create-dept-body') as HTMLTextAreaElement).value);
                    makeRequest('/api/v1/admin/departments', 'POST', body);
                  }}
                  disabled={loading}
                  data-testid="button-create-dept"
                >
                  <Send className="w-4 h-4 mr-2" />
                  Create Department
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>List Departments</CardTitle>
                <CardDescription>
                  GET /api/v1/admin/departments - Lists all departments
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button
                  onClick={() => makeRequest('/api/v1/admin/departments', 'GET')}
                  disabled={loading}
                  variant="outline"
                  data-testid="button-list-depts"
                >
                  Fetch Departments
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Channels Tab */}
          <TabsContent value="channels" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Create Channel</CardTitle>
                <CardDescription>
                  POST /api/v1/channels - Requires authentication
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {!apiKey && (
                  <Badge variant="destructive">Authentication required - Enter API key above</Badge>
                )}
                <div className="space-y-2">
                  <label className="text-sm font-medium">Request Body (JSON)</label>
                  <Textarea
                    className="font-mono text-sm"
                    rows={6}
                    defaultValue={JSON.stringify({
                      phoneNumber: "551199999001",
                      metaPhoneId: "123456789012345",
                      metaToken: "EAAxxxxxxxxxxxxx",
                      isActive: 1
                    }, null, 2)}
                    id="create-channel-body"
                    data-testid="textarea-create-channel"
                  />
                </div>
                <Button
                  onClick={() => {
                    const body = JSON.parse((document.getElementById('create-channel-body') as HTMLTextAreaElement).value);
                    makeRequest('/api/v1/channels', 'POST', body);
                  }}
                  disabled={loading || !apiKey}
                  data-testid="button-create-channel"
                >
                  <Send className="w-4 h-4 mr-2" />
                  Create Channel
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>List Channels</CardTitle>
                <CardDescription>
                  GET /api/v1/channels - Returns channels for authenticated department
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button
                  onClick={() => makeRequest('/api/v1/channels', 'GET')}
                  disabled={loading || !apiKey}
                  variant="outline"
                  data-testid="button-list-channels"
                >
                  Fetch Channels
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Messages Tab */}
          <TabsContent value="messages" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Send Message</CardTitle>
                <CardDescription>
                  POST /api/v1/send - The main endpoint for sending WhatsApp messages
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {!apiKey && (
                  <Badge variant="destructive">Authentication required - Enter API key above</Badge>
                )}
                <div className="space-y-2">
                  <label className="text-sm font-medium">Request Body (JSON)</label>
                  <Textarea
                    className="font-mono text-sm"
                    rows={8}
                    defaultValue={JSON.stringify({
                      to: "5511999999999",
                      type: "template",
                      templateName: "boleto_vencimento",
                      templateVariables: ["João Silva", "R$ 150,00"],
                      metadata: {
                        boleto_id: "998877"
                      }
                    }, null, 2)}
                    id="send-message-body"
                    data-testid="textarea-send-message"
                  />
                </div>
                <Button
                  onClick={() => {
                    const body = JSON.parse((document.getElementById('send-message-body') as HTMLTextAreaElement).value);
                    makeRequest('/api/v1/send', 'POST', body);
                  }}
                  disabled={loading || !apiKey}
                  data-testid="button-send-message"
                >
                  <Send className="w-4 h-4 mr-2" />
                  Send Message
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Message History</CardTitle>
                <CardDescription>
                  GET /api/v1/messages - View sent messages
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button
                  onClick={() => makeRequest('/api/v1/messages', 'GET')}
                  disabled={loading || !apiKey}
                  variant="outline"
                  data-testid="button-list-messages"
                >
                  Fetch Messages
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Webhooks Tab */}
          <TabsContent value="webhooks" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Configure Webhook</CardTitle>
                <CardDescription>
                  POST /api/v1/webhooks - Set callback URL for status updates
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {!apiKey && (
                  <Badge variant="destructive">Authentication required - Enter API key above</Badge>
                )}
                <div className="space-y-2">
                  <label className="text-sm font-medium">Request Body (JSON)</label>
                  <Textarea
                    className="font-mono text-sm"
                    rows={6}
                    defaultValue={JSON.stringify({
                      callbackUrl: "https://myapp.com/webhook/nexus",
                      events: ["message.sent", "message.delivered", "message.read"],
                      isActive: 1,
                      secret: "webhook_secret_123"
                    }, null, 2)}
                    id="create-webhook-body"
                    data-testid="textarea-create-webhook"
                  />
                </div>
                <Button
                  onClick={() => {
                    const body = JSON.parse((document.getElementById('create-webhook-body') as HTMLTextAreaElement).value);
                    makeRequest('/api/v1/webhooks', 'POST', body);
                  }}
                  disabled={loading || !apiKey}
                  data-testid="button-create-webhook"
                >
                  <Webhook className="w-4 h-4 mr-2" />
                  Configure Webhook
                </Button>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Response Display */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Code className="w-5 h-5" />
              Response
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Textarea
              className="font-mono text-sm min-h-[300px]"
              value={response}
              readOnly
              placeholder="Response will appear here..."
              data-testid="textarea-response"
            />
          </CardContent>
        </Card>

        {/* Documentation */}
        <Card>
          <CardHeader>
            <CardTitle>API Overview</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <h3 className="font-semibold mb-2">Authentication</h3>
              <p className="text-sm text-muted-foreground">
                Most endpoints require the <code className="bg-muted px-1 py-0.5 rounded">X-Nexus-Token</code> header with your department API key.
                Admin endpoints require <code className="bg-muted px-1 py-0.5 rounded">X-Nexus-Admin-Token</code> header.
              </p>
            </div>
            <div>
              <h3 className="font-semibold mb-2">Getting Started</h3>
              <ol className="text-sm text-muted-foreground list-decimal list-inside space-y-1">
                <li>Create a department using the Admin tab (stores API key)</li>
                <li>Copy the generated API key and enter it in the Authentication section</li>
                <li>Create a WhatsApp channel for your department</li>
                <li>Start sending messages!</li>
              </ol>
            </div>
            <div>
              <h3 className="font-semibold mb-2">Architecture</h3>
              <p className="text-sm text-muted-foreground">
                NexusCore uses a queue-based system with BullMQ. Each department has its own queue,
                preventing one department's high volume from blocking others. Messages are processed
                asynchronously and status updates are tracked in the database.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
