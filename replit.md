# NexusCore Enterprise Gateway

## Overview
NexusCore is a multi-tenant WhatsApp Business API Gateway designed for enterprises. It provides isolated API keys, phone numbers (channels), and message management for each department. The platform aims to streamline WhatsApp communication for businesses, offering features like comprehensive analytics, budget control, and a user-friendly interface. Its core business vision is to provide a robust, scalable, and secure solution for managing business-to-customer interactions over WhatsApp, with a focus on ease of use and detailed operational insights in the Brazilian market.

## User Preferences
I prefer iterative development with small, reversible changes. Ask for confirmation before making significant architectural changes or adding new external dependencies. I value clear, concise explanations and well-documented code. Please ensure all new features include corresponding updates to documentation. Do not make changes to files or folders related to sensitive credentials unless explicitly instructed and after discussing the security implications.

## System Architecture

### Core Features
- **Multi-tenant Architecture**: Isolated API keys and resources per department.
- **Admin & Department Management**: CRUD interfaces for departments and channels.
- **Message Management**: Send and receive WhatsApp messages, template management.
- **Contacts Management**: CRUD interface for managing contacts with name and phone number, integrated with messaging page.
- **Budget Control**: Monthly spending limits, cost reservation, and automatic blocking.
- **Analytics Dashboard**: KPIs, interactive charts, and filterable message table for performance insights.
- **Error Visibility**: Detailed error explanations for failed messages.
- **Localization**: Full Portuguese BR localization and BRL currency display.
- **Exchange Rate Tracking**: Captures USD to BRL exchange rates for audit.

### Technical Implementation
- **Runtime**: Node.js with TypeScript.
- **Framework**: Express.js for the API.
- **Database**: PostgreSQL (Drizzle ORM).
- **Authentication**:
    - **Admin**: `X-Nexus-Admin-Token` validated against `ADMIN_API_KEY`.
    - **Department**: `X-Nexus-Token` with bcrypt hashing and SHA-256 fingerprint for O(1) indexed lookup and secure verification.
- **Queue System**: BullMQ with Redis for asynchronous message processing, including a graceful fallback to synchronous processing if Redis is unavailable.
- **API Endpoints**: Structured admin and department-specific endpoints for managing resources and sending messages.
- **Security**: Mandatory `ADMIN_API_KEY`, API key generation with `sk_{department_slug}_{32_char_nanoid}` format, resource isolation middleware, and audit logging.
- **Frontend**: React-based application providing login, messaging, template management, contacts management, and a comprehensive analytics dashboard. Features include channel selection, contact selector with manual/saved options, text/template message composition, message history, and robust filtering capabilities.

### Design Decisions
- **SHA-256 Fingerprint**: For efficient API key lookup (O(1)).
- **Bcrypt + Fingerprint**: Balances lookup speed with strong security.
- **Department Isolation**: Enforced via middleware at every endpoint, including contacts management.
- **Queue Fallback**: Ensures system resilience even if Redis is down.
- **Fail-Fast Security**: Prevents server startup without proper `ADMIN_API_KEY` configuration.
- **Phone Normalization**: Brazilian phone numbers automatically normalized (13 digits → 12 digits by removing duplicate "9" at position 4).

## External Dependencies
- **WhatsApp Business API**: For sending and receiving messages.
- **PostgreSQL**: Primary database for all application data (via Drizzle ORM).
- **Redis**: Used by BullMQ for the message queuing system.
- **Brazilian Central Bank API**: Fetches daily PTAX exchange rates for USD to BRL conversion.