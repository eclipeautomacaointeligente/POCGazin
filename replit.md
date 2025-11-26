# NexusCore Enterprise Gateway

## Overview
WhatsApp Business API Gateway with multi-tenant architecture. Each department gets isolated API keys, phone numbers (channels), and message management.

## Recent Changes (November 26, 2025)
- ✅ **Enum Status Bug Fix**: Fixed critical bug preventing message sending
  - Error was: "invalid input value for enum message_status: 'failed'"
  - Fixed all English enum references to PT-BR (falhou, enviada, entregue, lida, pendente)
  - Updated storage.ts: getMonthlySpendingByDepartment now filters by 'falhou' instead of 'failed'
  - Updated storage.ts: updateMessageStatus uses PT-BR status values for timestamp logic
  - Updated routes.ts: API response changed from status:'queued' to status:'pendente'
  - Added errorCode and exchangeRateBRL fields to IStorage.createMessage interface
  - All E2E tests passing - messages send successfully without enum errors
- ✅ **Portuguese BR Localization**: Complete translation of frontend to Portuguese BR
  - Status values persisted in PT-BR (pendente, enviada, entregue, lida, falhou)
  - Analytics dashboard fully translated (Painel de Analytics)
  - Sidebar menu items translated
  - Webhook handler maps Meta API statuses (English) to PT-BR before database persistence
  - Schema default status corrected from "queued" to "pendente"
- ✅ **BRL Currency Display**: All costs displayed in Brazilian Reals (R$)
  - Analytics KPIs show R$ totals
  - Message table shows individual costs in R$
  - MESSAGE_COSTS_CENTS already in BRL (no conversion needed)
- ✅ **Exchange Rate Tracking**: USD to BRL exchange rate capture for audit purposes
  - New column `exchangeRateBRL` added to central_messages table
  - Service `exchange-rate.ts` fetches daily PTAX rate from Brazilian Central Bank
  - Rate cached for 1 hour with fallback to 5.50
  - Rate saved at message creation time for historical accuracy
- ✅ **Admin Pages**: Complete CRUD interfaces for department and channel management
  - `/admin/departamentos`: Create, list, edit, delete departments
  - `/admin/canais`: Create, list, edit, delete channels with department association
  - Sidebar section "Administração" with Shield icon for admin access
- ✅ **Analytics Dashboard**: Comprehensive analytics page with KPIs, interactive charts, and filterable message table
- ✅ **Error Visibility**: Enhanced UI with tooltips showing detailed error explanations for failed messages
- ✅ **Template Language**: Dynamic language selection from database for WhatsApp templates
- ✅ **Reliability Fixes**: Complete error capture (errorMessage + errorCode), prevention of stuck messages
- ✅ **Frontend Messaging Dashboard**: Complete React frontend with login, messaging, and template management
- ✅ **Message Templates**: Database table for reusable templates with variable substitution
- ✅ **Channel Selection**: Frontend allows selecting specific phone numbers for sending messages
- ✅ **Security Enhancement**: ADMIN_API_KEY now mandatory with fail-fast validation on startup (minimum 32 characters)
- ✅ **Performance Optimization**: Added SHA-256 fingerprint column to departments table for O(1) API key lookup
- ✅ **Index Optimization**: Created index on apiKeyFingerprint column to prevent full table scans
- ✅ **Database Schema**: All tables created with proper relationships and indexes
- ✅ **Authentication System**: API Key validation with bcrypt hashing + SHA-256 fingerprint lookup
- ✅ **Queue System**: BullMQ with Redis, fallback to synchronous processing when Redis unavailable
- ✅ **Meta WhatsApp Integration**: Real API integration with proper authentication and error handling
- ✅ **Webhook System**: Secure signature verification (HMAC SHA-256), status update processing, department callback forwarding
- ✅ **Budget Control System**: DB-level aggregation for monthly spending, queued message cost reservation, automatic department blocking at budget limit

## Project Architecture

### Database Schema (Drizzle ORM)
```
departments (Multi-tenant isolation)
├── id (serial)
├── name
├── apiKeyHash (bcrypt hashed)
├── apiKeyFingerprint (SHA-256 for fast lookup) [INDEXED]
├── monthlyBudgetCents (budget limit in cents)
└── isActive

channels (Phone numbers per department)
├── id (serial)
├── departmentId → departments.id
├── phoneNumber (unique)
├── metaBusinessAccountId
├── metaPhoneNumberId
└── isActive

centralMessages (Unified message log)
├── id (serial)
├── departmentId → departments.id
├── channelId → channels.id
├── direction (inbound/outbound)
├── contactPhone (recipient WhatsApp ID)
├── messageType
├── messageBody
├── metaMessageId
├── status (queued/sent/delivered/failed)
├── costCents (message cost for budget tracking)
└── timestamps

apiLogs (Audit trail)
├── id (serial)
├── departmentId → departments.id
├── endpoint
├── method
├── statusCode
├── responseTime
└── timestamp
```

### API Endpoints

#### Admin Endpoints (X-Nexus-Admin-Token required)
```
POST   /api/v1/admin/departments          Create department (returns API key once)
GET    /api/v1/admin/departments          List all departments
GET    /api/v1/admin/departments/:id      Get department details
PATCH  /api/v1/admin/departments/:id      Update department
DELETE /api/v1/admin/departments/:id      Delete department
```

#### Department Endpoints (X-Nexus-Token required)
```
POST   /api/v1/channels                   Create channel
GET    /api/v1/channels                   List my channels
GET    /api/v1/channels/:id               Get channel details
PATCH  /api/v1/channels/:id               Update channel
DELETE /api/v1/channels/:id               Delete channel

POST   /api/v1/send                       Send WhatsApp message (budget-enforced)
GET    /api/v1/messages                   List my messages
GET    /api/v1/messages/:id               Get message details
GET    /api/v1/budget                     Get budget summary (limit, spent, remaining)

POST   /api/v1/webhooks/meta              Receive Meta webhooks
```

### Authentication Flow

1. **Admin Authentication**: 
   - Header: `X-Nexus-Admin-Token: <ADMIN_API_KEY>`
   - Used for: Department management
   - Validated against env var ADMIN_API_KEY

2. **Department Authentication**:
   - Header: `X-Nexus-Token: sk_department_xxxxx`
   - Lookup: SHA-256 fingerprint → indexed query → single bcrypt compare
   - Injects: `req.departmentId` for resource isolation

### Security Features

- **API Key Generation**: Format `sk_{department_slug}_{32_char_nanoid}`
- **Storage**: bcrypt hash (12 rounds) + SHA-256 fingerprint for fast lookup
- **Lookup Performance**: O(1) indexed fingerprint lookup before bcrypt verification
- **Resource Isolation**: Middleware ensures departments only access their data
- **Audit Logging**: All API requests logged to apiLogs table
- **Admin Key Validation**: Server fails to start without ADMIN_API_KEY (min 32 chars)

### Queue System (BullMQ + Redis)

```typescript
// Graceful fallback when Redis unavailable
if (redisAvailable) {
  await messageQueue.add('send-message', payload);
} else {
  await processMessageSynchronously(payload);
}
```

**Workers**: Auto-initialized on startup for all active departments
**Processing**: Async via Redis or synchronous fallback

### Services

**MetaWrapper** (`server/services/meta-wrapper.ts`)
- Abstracts WhatsApp Business API complexity
- Handles message formatting and API calls
- Real Meta API integration with proper authentication

**QueueManager** (`server/services/queue-manager.ts`)
- BullMQ integration with department-specific workers
- Automatic fallback to synchronous processing
- Error handling and retry logic

**BudgetManager** (`server/services/budget-manager.ts`)
- Message cost calculation based on Meta pricing
- DB-level monthly spending aggregation
- Budget enforcement with auto-blocking
- Queued message cost reservation

## Environment Variables

### Required
```bash
ADMIN_API_KEY=<minimum_32_characters>  # Critical security requirement
DATABASE_URL=<postgres_connection>      # Auto-configured by Replit
```

### Optional
```bash
REDIS_URL=<redis_connection>           # For queue system (graceful fallback)
META_API_VERSION=v21.0                 # WhatsApp API version
```

## Development Setup

```bash
# Install dependencies
npm install

# Push schema to database
npm run db:push

# Start development server
npm run dev
```

## Testing Flow

1. **Create Department** (Admin):
```bash
curl -X POST http://localhost:5000/api/v1/admin/departments \
  -H "X-Nexus-Admin-Token: your_admin_key" \
  -H "Content-Type: application/json" \
  -d '{"name":"Sales Department","description":"Sales team"}'

# Response includes API key (shown only once!)
{
  "success": true,
  "data": {
    "id": 1,
    "name": "Sales Department",
    "apiKey": "sk_sales_department_abc123..."
  }
}
```

2. **Create Channel** (Department):
```bash
curl -X POST http://localhost:5000/api/v1/channels \
  -H "X-Nexus-Token: sk_sales_department_abc123..." \
  -H "Content-Type: application/json" \
  -d '{
    "phoneNumber": "+5511999999999",
    "metaBusinessAccountId": "123456",
    "metaPhoneNumberId": "789012"
  }'
```

3. **Send Message** (Department):
```bash
curl -X POST http://localhost:5000/api/v1/send \
  -H "X-Nexus-Token: sk_sales_department_abc123..." \
  -H "Content-Type: application/json" \
  -d '{
    "channelId": 1,
    "to": "+5511888888888",
    "type": "text",
    "text": {"body": "Hello from NexusCore!"}
  }'
```

## Key Design Decisions

1. **SHA-256 Fingerprint**: Prevents O(n) table scans during auth, enables O(1) indexed lookup
2. **Bcrypt + Fingerprint**: Combines fast lookup (SHA-256) with secure verification (bcrypt)
3. **Department Isolation**: Middleware-enforced at every endpoint
4. **Queue Fallback**: Graceful degradation when Redis unavailable (Replit limitation)
5. **Fail-Fast Security**: Server won't start without ADMIN_API_KEY configured properly

## Tech Stack

- **Runtime**: Node.js + TypeScript
- **Framework**: Express.js
- **Database**: PostgreSQL (Neon)
- **ORM**: Drizzle ORM
- **Queue**: BullMQ + Redis (with fallback)
- **Auth**: bcrypt + SHA-256 fingerprinting
- **Validation**: Zod schemas

## Production Deployment

1. Set environment variables (especially ADMIN_API_KEY)
2. Ensure PostgreSQL database is available
3. Run `npm run db:push` to sync schema
4. Configure Redis for optimal queue performance (optional)
5. Start server with `npm start`

## Frontend Architecture

### Components
```
client/src/
├── App.tsx                   # Main app with routing and AuthProvider
├── lib/
│   ├── auth-context.tsx      # Authentication context with localStorage
│   └── queryClient.ts        # TanStack Query with auto-auth headers
├── components/
│   └── app-sidebar.tsx       # Navigation sidebar with channel selector
└── pages/
    ├── login.tsx             # API key login page
    ├── messaging.tsx         # Message composer with template selection
    ├── templates.tsx         # Template CRUD management
    └── analytics.tsx         # Analytics dashboard with KPIs and charts
```

### Authentication Flow
1. User enters department API key on login page
2. Key stored in localStorage as `nexus_api_key`
3. TanStack Query's default queryFn auto-injects `X-Nexus-Token` header
4. 401 responses trigger logout and redirect to login

### Features
- **Channel Selection**: Select phone number from sidebar to send messages
- **Text Messages**: Direct text composition with recipient input
- **Template Messages**: Select pre-configured templates, fill variables, preview
- **Message History**: View sent/received messages with status badges
- **Template Management**: Create, edit, delete message templates
- **Analytics Dashboard**: Comprehensive analytics with KPIs, charts, and filters

### Analytics Dashboard
The analytics dashboard (`/analytics`) provides deep insights into messaging performance:

**Key Performance Indicators (KPIs)**:
- Total Messages (with date range)
- Success Rate (percentage)
- Messages Sent (successfully delivered)
- Messages Failed (with errors)
- Total Cost (USD accumulated)

**Interactive Charts**:
- **Timeline Chart**: Line graph showing message volume over time (total, sent, failed)
- **Status Distribution**: Pie chart displaying breakdown by status (sent, delivered, read, failed, queued)
- **Top Recipients**: Bar chart highlighting the 10 most contacted phone numbers

**Advanced Filters**:
- **Date Range**: Today, 7 days, 14 days, 30 days, 90 days
- **Status Filter**: All, Sent, Delivered, Read, Failed, Queued
- **Channel Filter**: Filter by specific phone number
- **Search**: Find messages by phone number or content

**Message Table**:
- Paginated view (50 messages per page)
- Real-time updates (auto-refresh every 10 seconds)
- Columns: Date/Time, Recipient, Type, Content, Status, Cost
- Smart pagination controls with page numbers

**Technical Features**:
- Memoized data processing for optimal performance
- Empty states for charts when no data available
- Loading skeletons during data fetch
- Responsive grid layouts for all screen sizes

## Future Enhancements

- [x] Frontend messaging dashboard (COMPLETED)
- [x] Message templates management (COMPLETED)
- [x] Analytics dashboard with KPIs and charts (COMPLETED)
- [ ] Frontend admin dashboard for department management
- [ ] Rate limiting per department
- [ ] Multi-language support
- [ ] WebSocket for real-time updates
- [ ] Budget alert notifications (email/webhook)
- [ ] Transaction-level budget protection (prevent race conditions)
- [ ] Server-side filtering and pagination for analytics (scalability)
