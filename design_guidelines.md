# NexusCore WhatsApp Business Gateway - Design Guidelines

## Project Context
Enterprise-grade WhatsApp Business API Gateway dashboard for managing message sending, receiving, and template-based communications. Production-ready interface focused on operational efficiency for business communications teams.

## Design Approach
**Design System**: Fluent Design (Microsoft) - optimal for enterprise productivity tools with data-heavy interfaces and complex workflows.

**Theme Configuration**: Pre-configured light/dark theme with HSL-based design tokens already established. Implementation uses provided theme values without modification.

## Typography
**Fonts** (from theme configuration):
- Primary (Light): 'Lora' serif for elegant, professional tone
- Primary (Dark): 'Open Sans' sans-serif for clean readability
- Mono (Light): 'Space Grotesk' for code/phone numbers
- Mono (Dark): 'Menlo' for technical content

**Hierarchy**:
- Dashboard Title: text-2xl font-semibold
- Section Headers: text-lg font-semibold
- Message Content: text-base font-normal
- Metadata/timestamps: text-sm font-normal
- Phone Numbers: font-mono text-sm

## Layout System
**Spacing Units**: Tailwind primitives using p-4, p-6, gap-4, gap-6 for consistency

**Core Structure**:
- Fixed Sidebar: w-64 (256px), full height, contains navigation and channel selector
- Main Content: flex-1 with max-w-7xl, contains message composer and history
- Message Composer: Fixed height section (h-80) at top of main area
- Message History: Scrollable area filling remaining vertical space

**Grid Patterns**:
- Template Grid: grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4
- Message History: Single column, stacked chronologically
- Variable Fields: Two-column layout for template variable inputs

## Component Library

### Sidebar Navigation
**Structure**: Fixed left panel with hierarchical navigation
- Logo/brand area (h-16, p-4)
- Channel selector dropdown (prominent, full-width button with phone number display)
- Navigation menu items (p-3 each, with icons from Heroicons)
- User profile section at bottom

**Channel Selector**:
- Dropdown showing WhatsApp phone numbers
- Display format: "+1 (555) 123-4567" with country flag icon
- Active channel highlighted with primary theme color
- Subtitle showing channel status/last activity

### Message Composer Panel
**Layout**: Three-column tabbed interface
- Tab 1: "New Message" - Freeform text composition
- Tab 2: "Templates" - Pre-defined message templates with variables
- Tab 3: "Scheduled" - Queue management

**New Message Tab**:
- Recipient input field (p-3, with phone number validation)
- Large textarea (h-48, resize-none, font-sans)
- Character counter (bottom-right, text-sm)
- Send button (bottom-right, primary color)
- Quick actions toolbar (formatting, emoji, attachments via Heroicons)

**Templates Tab**:
- Template search/filter bar (top, w-full)
- Template cards grid (3 columns on lg, 2 on md, 1 on mobile)
- Each card shows: template name, preview text (truncated), category badge, use count
- Click to expand: shows full template with variable input fields
- Variable inputs: Two-column form grid with labeled text inputs
- Preview pane: Real-time message preview with variables populated
- Send button with recipient selector

### Template Card Design
**Structure**:
- Card height: min-h-32, p-4
- Header: Template name (font-semibold) + category badge
- Body: Preview text (line-clamp-2)
- Footer: Metadata row (icon + use count, icon + last used date)
- Hover state: subtle elevation increase
- Selected state: border highlight with primary color

### Message History View
**Layout**: Infinite scroll list, chat-interface style
- Messages grouped by date with date separator headers
- Two-column alternating layout: sent messages (right-aligned), received messages (left-aligned)
- Each message bubble includes: content, timestamp, status indicator, template badge (if applicable)

**Message Bubble**:
- Max width: max-w-2xl
- Padding: p-4
- Sent messages: ml-auto, text-right alignment
- Received messages: mr-auto, text-left alignment
- Metadata row: timestamp (text-xs), delivery status icon (Heroicons: check, double-check, clock)
- Template indicator: Small badge above bubble if sent via template

**Date Separators**:
- Sticky positioned headers
- Centered text with decorative lines: "Today", "Yesterday", "Dec 15, 2024"
- Typography: text-sm font-medium

### Search & Filter Bar
**Position**: Fixed to top of message history panel
- Search input: w-full with search icon (Heroicons: magnifying-glass)
- Filter buttons: Status (All/Sent/Received/Failed), Date range picker, Template filter
- Compact height: h-12, flex layout with gap-2

## Icons
**Library**: Heroicons (via CDN) - consistent with Fluent Design principles
- Navigation: home, chat-bubble-left-right, template, clock, cog-6-tooth
- Actions: paper-airplane (send), paperclip (attach), face-smile (emoji)
- Status: check, check-check (double check), clock, exclamation-triangle
- UI: chevron-down, magnifying-glass, x-mark, plus

## Accessibility
- All interactive elements meet 44px minimum touch target
- Form inputs include visible labels and placeholder text
- Focus indicators on all keyboard-navigable elements
- Status indicators use icons + text, not color alone
- Message timestamps in relative format with full date on hover

## Animations
**Minimal Usage**:
- Message send: subtle fade-out + slide-up (duration-200)
- Template card selection: border color transition (duration-150)
- Sidebar channel switch: fade transition for content swap (duration-300)
- No scroll-triggered animations or decorative motion

## Images
**Not applicable** - this is a data-focused dashboard without hero imagery. All visual elements are UI components, icons, and text content.