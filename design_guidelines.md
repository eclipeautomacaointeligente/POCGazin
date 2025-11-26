# NexusCore Enterprise Gateway - Design Guidelines

## Project Context
This is a **backend-first implementation** focused on API infrastructure, authentication, and data management. The current phase does not include frontend development beyond basic API documentation interfaces.

## Future Admin Dashboard (Not in Current Scope)

When the admin interface is eventually built, it should follow these principles:

### Design Approach
**Design System**: Fluent Design (Microsoft) - optimal for enterprise dashboards with data-heavy interfaces and productivity focus.

### Core Design Elements

**Typography**
- Primary: Inter or Work Sans (professional, readable)
- Headings: 600-700 weight
- Body: 400-500 weight
- Code/API responses: JetBrains Mono

**Layout System**
- Tailwind spacing: p-4, p-6, p-8 for consistency
- Grid-based layouts for data tables
- Sidebar navigation (fixed left, ~256px)
- Main content area with max-w-7xl constraint

**Component Library**
- Navigation: Fixed sidebar with department selector
- Data Tables: Sortable, filterable tables for logs, departments, channels
- Forms: Department creation, API key management, channel configuration
- Cards: Metrics dashboard (message volume, costs, status)
- Modals: Confirmation dialogs for critical actions (revoke API keys)
- Code blocks: For displaying API keys, webhook URLs, JSON payloads

### Dashboard Sections (Future)
1. **Super Admin Panel**: Department CRUD, API key revocation
2. **Logs Viewer**: Searchable ApiLogs and CentralMessages tables
3. **Metrics Dashboard**: Charts using Recharts (volume by department, costs, response rates)
4. **Channel Management**: Phone number configuration per department

### Current Phase Focus
API documentation interface (Swagger/OpenAPI) should be clean and functional - no custom styling required beyond default Swagger UI.

**Authentication Flow**: Simple token-based validation via `X-Nexus-Token` header - no login UI needed in current phase.