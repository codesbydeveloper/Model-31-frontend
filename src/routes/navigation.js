import {
  LayoutDashboard,
  Building2,
  MapPinned,
  UsersRound,
  Bot,
  Gauge,
  Users,
  Cable,
  Share2,
  BarChart3,
  Settings,
  UserRound,
  LogOut,
  MessageSquare,
  UserCheck,
  FileText,
  ClipboardList,
  ListOrdered,
  Timer,
  TrendingUp,
  AlertTriangle,
  Inbox,
  Contact,
  CalendarCheck,
  Handshake,
  Wallet,
  Sparkles,
  CheckSquare,
  CalendarClock,
  Target,
  PieChart,
  Link2,
  Fingerprint,
  Car,
  Activity,
  HeartPulse,
  Bell,
  SlidersHorizontal,
  Radar,
  MessageCircleHeart,
  Crosshair,
  Gift,
  CalendarHeart,
  Network,
  Globe2,
  Split,
  Workflow,
  Scale,
  ShieldCheck,
  Receipt,
  FileStack,
  Megaphone,
  ClipboardCheck,
  Wrench,
  Camera,
} from 'lucide-react'
import { ROLES } from '../data/roles'

/**
 * Centralized role-based navigation for Model 31.
 * Placeholder routes only — business modules come in later steps.
 */

export const SIDEBAR_COLLAPSED_KEY = 'autoflow_sidebar_collapsed'

export const FOOTER_NAV = [
  { label: 'Profile', path: '/profile', icon: UserRound },
  { label: 'Settings', pathKey: 'settings', icon: Settings },
  { label: 'Logout', action: 'logout', icon: LogOut },
]

export const ROLE_NAVIGATION = {
  [ROLES.SUPER_ADMIN]: [
    {
      label: 'Billing',
      path: '/super-admin/billing',
      icon: Wallet,
      title: 'Billing',
      subtitle: 'Rooftop billing · $31',
      description: 'Cars sold, amount owed, webhook health, export CSV, and View Rooftop.',
    },
    {
      label: 'Pilot Report',
      path: '/super-admin/pilot-report',
      icon: FileText,
      title: 'Pilot Report',
      subtitle: 'Screen 4 · 30-day GM scorecard',
      description: 'Generate the 8 KPIs, scorecard, review flags, and rooftop chain verify.',
    },
    {
      label: 'Quarantine Queue',
      path: '/super-admin/inventory/quarantine',
      icon: AlertTriangle,
      title: 'Quarantine Queue',
      subtitle: 'Held inventory rows',
      description: 'Approve or reject bad / unusual-price CSV rows before they go live.',
    },
    {
      label: 'Users',
      path: '/super-admin/users',
      icon: Users,
      title: 'Users',
      subtitle: 'Users & Roles',
      description: 'Add users, pick a role, and type the dealership name.',
    },
    {
      label: 'AI Control',
      path: '/super-admin/ai-control',
      icon: Bot,
      title: 'AI Control',
      subtitle: 'Global kill switch',
      description: 'Pause or start Model 31 AI for every rooftop. ON is active. OFF is paused.',
    },
  ],

  [ROLES.DEALERSHIP_ADMIN]: [
    {
      label: 'Settings',
      path: '/dealership/settings',
      icon: Settings,
      title: 'Settings',
      subtitle: 'Dealership Settings',
      description: 'Carrier, manager, intake, TCPA, and Daily CRM Feed.',
      isSettings: true,
    },
    {
      label: 'Inbox',
      path: '/dealership/conversations',
      icon: MessageSquare,
      title: 'Inbox',
      subtitle: 'SMS + Email Inbox',
      description: 'SMS and email threads with takeover, sold, and reassign.',
    },
    {
      label: 'CSV Hub',
      path: '/dealership/crm',
      icon: Contact,
      title: 'CSV Hub',
      subtitle: 'Inventory · Old leads · Sold',
      description: 'Upload Inventory, Old leads, and Sold CSVs with row reports.',
    },
    {
      label: 'Quarantine Queue',
      path: '/dealership/inventory/quarantine',
      icon: AlertTriangle,
      title: 'Quarantine Queue',
      subtitle: 'Held inventory rows',
      description: 'Approve or reject bad / unusual-price CSV rows before they go live.',
    },
    {
      label: 'Billboard',
      path: '/dealership/billboard',
      icon: Megaphone,
      title: 'Billboard',
      subtitle: 'Social posts that start a text',
      description: 'Copy a caption, a text link, and a QR code for any car.',
    },
  ],

  [ROLES.BDC_MANAGER]: [
    {
      label: 'Dashboard',
      path: '/bdc/dashboard',
      icon: LayoutDashboard,
      title: 'Dashboard',
      subtitle: 'BDC Manager Dashboard',
      description: 'BDC operations overview.',
    },
    {
      label: 'Qualified Leads',
      path: '/bdc/leads',
      icon: UserCheck,
      title: 'Qualified Leads',
      subtitle: 'Qualified Lead List',
      description: 'Review AI-qualified leads ready for dispatch.',
    },
    {
      label: 'Lead Queue',
      path: '/bdc/queue',
      icon: ListOrdered,
      title: 'Lead Queue',
      subtitle: 'BDC Lead Queue',
      description: 'Manage the live BDC lead queue.',
    },
    {
      label: 'Conversations',
      path: '/bdc/conversations',
      icon: MessageSquare,
      title: 'Conversations',
      subtitle: 'BDC Conversations',
      description: 'Monitor active BDC conversations.',
    },
    {
      label: 'SLA Monitoring',
      path: '/bdc/sla',
      icon: Timer,
      title: 'SLA Monitoring',
      subtitle: 'Service Level Monitoring',
      description: 'Track response times and SLA compliance.',
    },
    {
      label: 'Team Performance',
      path: '/bdc/team',
      icon: TrendingUp,
      title: 'Team Performance',
      subtitle: 'BDC Team Performance',
      description: 'Review BDC team productivity metrics.',
    },
    {
      label: 'Escalations',
      path: '/bdc/escalations',
      icon: AlertTriangle,
      title: 'Escalations',
      subtitle: 'Escalation Queue',
      description: 'Handle escalated leads and conversations.',
    },
  ],

  [ROLES.SALESPERSON]: [
    {
      label: 'Inbox',
      path: '/salesperson/conversations',
      icon: MessageSquare,
      title: 'Inbox',
      subtitle: 'Customer conversations',
      description: 'Continue conversations with your customers.',
      mobilePriority: true,
    },
    {
      label: 'My Billboard',
      path: '/salesperson/billboard',
      icon: Megaphone,
      title: 'My Billboard',
      subtitle: 'Your personal link, QR, and car posts',
      description: 'Copy your Billboard link and post cars with your REP code.',
      mobilePriority: true,
    },
    {
      label: 'Settings',
      path: '/salesperson/settings',
      icon: Settings,
      title: 'Settings',
      subtitle: 'View-only dealership settings',
      description: 'View carrier, manager, and TCPA settings (read-only).',
      isSettings: true,
    },
    {
      label: 'CSV Hub',
      path: '/salesperson/crm',
      icon: Contact,
      title: 'CSV Hub',
      subtitle: 'View-only CSV Hub',
      description: 'View Inventory, Old leads, and Sold upload tools (read-only).',
    },
  ],

  [ROLES.MARKETING_MANAGER]: [
    {
      label: 'Dashboard',
      path: '/marketing/dashboard',
      icon: LayoutDashboard,
      title: 'Marketing Dashboard',
      subtitle: 'Support portal for buyer signals and sales-script words. Model 31 does not auto-publish posts or videos.',
      description: 'Support portal for buyer signals and sales-script words. Model 31 does not auto-publish posts or videos.',
    },
    {
      label: 'Acquisition Dashboard',
      path: '/marketing/acquisition',
      icon: Radar,
      title: 'Customer Acquisition',
      subtitle:
        'Monitor customer engagement, buying signals, referrals, personas, communities and follow-up activity.',
      description:
        'Monitor customer engagement, buying signals, referrals, personas, communities and follow-up activity.',
      section: 'Customer Acquisition',
    },
    {
      label: 'Engagement',
      path: '/marketing/acquisition/engagement',
      icon: MessageCircleHeart,
      title: 'Engagement Tracking',
      subtitle:
        'Monitor customer interactions with dealership personas and marketing content.',
      description:
        'Monitor customer interactions with dealership personas and marketing content.',
      section: 'Customer Acquisition',
    },
    {
      label: 'Intent Signals',
      path: '/marketing/acquisition/intent',
      icon: Crosshair,
      title: 'Intent Signals',
      subtitle:
        'Identify customer conversations and engagement signals that may indicate purchase intent.',
      description:
        'Identify customer conversations and engagement signals that may indicate purchase intent.',
      section: 'Customer Acquisition',
    },
    {
      label: 'Referrals',
      path: '/marketing/acquisition/referrals',
      icon: Gift,
      title: 'Referral Engine',
      subtitle: 'Track referral opportunities and customer referral activity.',
      description: 'Track referral opportunities and customer referral activity.',
      section: 'Customer Acquisition',
    },
    {
      label: 'Life Events',
      path: '/marketing/acquisition/life-events',
      icon: CalendarHeart,
      title: 'Life Event Signals',
      subtitle:
        'Review customer signals that may indicate a change in vehicle needs.',
      description:
        'Review customer signals that may indicate a change in vehicle needs.',
      section: 'Customer Acquisition',
    },
    {
      label: 'Personas',
      path: '/marketing/acquisition/personas',
      icon: Network,
      title: 'Persona Network',
      subtitle: 'Manage marketing personas and compare their audience engagement.',
      description: 'Manage marketing personas and compare their audience engagement.',
      section: 'Customer Acquisition',
    },
    {
      label: 'Communities',
      path: '/marketing/acquisition/communities',
      icon: Globe2,
      title: 'Community Groups',
      subtitle:
        'Track dealership community presence and customer engagement opportunities.',
      description:
        'Track dealership community presence and customer engagement opportunities.',
      section: 'Customer Acquisition',
    },
    {
      label: 'Follow-Up Sequences',
      path: '/marketing/acquisition/follow-ups',
      icon: Workflow,
      title: 'Follow-Up Sequences',
      subtitle:
        'Manage structured multi-day follow-up workflows for eligible customer leads.',
      description:
        'Manage structured multi-day follow-up workflows for eligible customer leads.',
      section: 'Customer Acquisition',
    },
    {
      label: 'Sales Scripts',
      path: '/marketing/content',
      icon: Sparkles,
      title: 'Sales Scripts',
      subtitle: 'Generate sales-script words only. No video or auto-publish.',
      description: 'Generate sales-script words only. No video or auto-publish.',
    },
    {
      label: 'Approval Queue',
      path: '/marketing/approval',
      icon: CheckSquare,
      title: 'Approval Queue',
      subtitle: 'Review sales scripts before they go to the salesperson.',
      description: 'Review sales scripts before they go to the salesperson.',
    },
    {
      label: 'Scheduled Posts',
      path: '/marketing/scheduled',
      icon: CalendarClock,
      title: 'Scheduled Posts',
      subtitle: 'Model 31 does not auto-publish. Use this only as a reminder list.',
      description: 'Model 31 does not auto-publish. Use this only as a reminder list.',
    },
    {
      label: 'Social Accounts',
      path: '/marketing/social',
      icon: Share2,
      title: 'Social Accounts',
      subtitle: 'Connect and manage dealership social platforms.',
      description: 'Connect and manage dealership social platforms.',
    },
    {
      label: 'Campaigns',
      path: '/marketing/campaigns',
      icon: Target,
      title: 'Campaigns',
      subtitle: 'Plan and monitor marketing campaigns.',
      description: 'Plan and monitor marketing campaigns.',
    },
    {
      label: 'Performance',
      path: '/marketing/performance',
      icon: PieChart,
      title: 'Marketing Performance',
      subtitle: 'Analyze channel and campaign performance.',
      description: 'Analyze channel and campaign performance.',
    },
    {
      label: 'Attribution',
      path: '/marketing/attribution',
      icon: Link2,
      title: 'Marketing Attribution',
      subtitle: 'Track lead and conversion attribution.',
      description: 'Track lead and conversion attribution.',
    },
  ],
  [ROLES.SERVICE_ADVISOR]: [
    {
      label: 'Dashboard',
      path: '/service-advisor/dashboard',
      icon: LayoutDashboard,
      title: 'Service Advisor',
      subtitle: 'Today’s service appointments and repair orders.',
      description: 'Today’s service appointments and repair orders.',
    },
    {
      label: 'Appointments',
      path: '/service-advisor/appointments',
      icon: CalendarCheck,
      title: 'Service Appointments',
      subtitle: 'Customers booked for service today.',
      description: 'Customers booked for service today.',
    },
    {
      label: 'Repair Orders',
      path: '/service-advisor/jobs',
      icon: Wrench,
      title: 'Repair Orders',
      subtitle: 'Write-up and track jobs for your customers.',
      description: 'Write-up and track jobs for your customers.',
    },
  ],
  [ROLES.SERVICE_MANAGER]: [
    {
      label: 'Dashboard',
      path: '/service-manager/dashboard',
      icon: LayoutDashboard,
      title: 'Service Manager',
      subtitle: 'Shop performance, open jobs, and delays.',
      description: 'Shop performance, open jobs, and delays.',
    },
    {
      label: 'All Jobs',
      path: '/service-manager/jobs',
      icon: ClipboardList,
      title: 'Shop Repair Orders',
      subtitle: 'All open and completed service jobs.',
      description: 'All open and completed service jobs.',
    },
    {
      label: 'Advisors',
      path: '/service-manager/advisors',
      icon: Users,
      title: 'Service Advisors',
      subtitle: 'Advisor load, completions, and CSI.',
      description: 'Advisor load, completions, and CSI.',
    },
    {
      label: 'Delayed Jobs',
      path: '/service-manager/delayed',
      icon: AlertTriangle,
      title: 'Delayed Jobs',
      subtitle: 'Jobs waiting on parts or delayed in the shop.',
      description: 'Jobs waiting on parts or delayed in the shop.',
    },
  ],
  [ROLES.SERVICE_MERCHANDISING]: [
    {
      label: 'Dashboard',
      path: '/merchandising/dashboard',
      icon: LayoutDashboard,
      title: 'Merchandising',
      subtitle: 'Photos, listings, and aged inventory.',
      description: 'Photos, listings, and aged inventory.',
    },
    {
      label: 'Inventory',
      path: '/merchandising/inventory',
      icon: Car,
      title: 'Merchandising Inventory',
      subtitle: 'Vehicle photos, price, and listing status.',
      description: 'Vehicle photos, price, and listing status.',
    },
    {
      label: 'Quarantine Queue',
      path: '/merchandising/inventory/quarantine',
      icon: AlertTriangle,
      title: 'Quarantine Queue',
      subtitle: 'Held inventory rows requiring authorized review.',
      description: 'Review and resolve rejected or suspicious inventory rows.',
    },
    {
      label: 'Price Approval',
      path: '/merchandising/inventory/price-approval',
      icon: ShieldCheck,
      title: 'Price Approval',
      subtitle: 'Review suspicious low uploaded prices before they become live.',
      description: 'Approve or reject held inventory price changes.',
    },
    {
      label: 'Batch History',
      path: '/merchandising/inventory/batch-history',
      icon: FileStack,
      title: 'Inventory Batch History',
      subtitle: 'Review inventory-file upload outcomes and source details.',
      description: 'View accepted, rejected, and duplicate rows for each upload.',
    },
    {
      label: 'Vehicle Locks',
      path: '/merchandising/inventory/vehicle-locks',
      icon: Car,
      title: 'Vehicle Locks',
      subtitle: 'View vehicles temporarily held for customers.',
      description: 'Review vehicle lock status, customer, lead, and expiry information.',
    },
    {
      label: 'Audit Log',
      path: '/merchandising/inventory/audit-log',
      icon: ClipboardList,
      title: 'Audit Log',
      subtitle: 'Review recorded decisions, safeguards, and approvals.',
      description: 'View AI quote decisions, blocked prices, locks, authorizations, and approvals.',
    },
    {
      label: 'Needs Photos',
      path: '/merchandising/photos',
      icon: Camera,
      title: 'Needs Photos',
      subtitle: 'Vehicles that still need photo work.',
      description: 'Vehicles that still need photo work.',
    },
  ],
}

export function getNavForRole(role) {
  return ROLE_NAVIGATION[role] || []
}

export function findNavItemByPath(pathname, role) {
  const items = getNavForRole(role)
  return (
    items.find((item) => item.path === pathname) ||
    items.find(
      (item) =>
        pathname.startsWith(`${item.path}/`) &&
        // Prefer exact module match over dashboard prefix collisions
        item.path.split('/').length >= pathname.split('/').length - 1,
    ) ||
    items.find((item) => pathname.startsWith(`${item.path}/`)) ||
    null
  )
}

export function getSettingsPathForRole(role) {
  const settingsItem = getNavForRole(role).find((item) => item.isSettings)
  if (settingsItem) return settingsItem.path
  // Super Admin (and roles without dealership settings) — no empty placeholder
  return ''
}

export function getAllRolePaths() {
  return Object.values(ROLE_NAVIGATION).flatMap((items) =>
    items.map((item) => item.path),
  )
}

export function getPageTitle(pathname, role) {
  if (/^\/super-admin\/dealerships\/[^/]+$/.test(pathname)) {
    return 'Dealership Details'
  }
  if (/^\/super-admin\/leads\/[^/]+$/.test(pathname)) {
    return 'Lead Details'
  }
  if (/^\/salesperson\/leads\/[^/]+$/.test(pathname)) {
    return 'Lead Details'
  }
  if (/^\/salesperson\/appointments\/[^/]+$/.test(pathname)) {
    return 'Appointment Details'
  }
  if (/^\/service-advisor\/jobs\/[^/]+$/.test(pathname) || /^\/service-manager\/jobs\/[^/]+$/.test(pathname)) {
    return 'Repair Order'
  }
  if (/^\/merchandising\/inventory\/[^/]+$/.test(pathname)) {
    return 'Vehicle Merchandising'
  }
  if (/^\/salesperson\/scripts\/[^/]+$/.test(pathname)) {
    return 'Script Details'
  }
  if (/^\/marketing\/acquisition\/engagement\/[^/]+$/.test(pathname)) {
    return 'Engagement Details'
  }
  if (/^\/marketing\/acquisition\/personas\/[^/]+$/.test(pathname)) {
    return 'Persona Details'
  }
  if (/^\/marketing\/acquisition\/communities\/[^/]+$/.test(pathname)) {
    return 'Community Details'
  }
  if (/^\/marketing\/acquisition\/follow-ups\/[^/]+$/.test(pathname)) {
    return 'Follow-Up Sequence'
  }
  if (/^\/marketing\/content\/create$/.test(pathname)) {
    return 'Create Sales Script'
  }
  if (/^\/marketing\/content\/[^/]+$/.test(pathname)) {
    return 'Script Details'
  }
  if (/^\/marketing\/campaigns\/[^/]+$/.test(pathname)) {
    return 'Campaign Details'
  }
  if (/^\/super-admin\/events\/[^/]+$/.test(pathname)) {
    return 'Event Details'
  }
  if (/^\/super-admin\/crm-integrations\/[^/]+$/.test(pathname)) {
    return 'CRM Connection Details'
  }
  if (/^\/super-admin\/customer-identity\/[^/]+$/.test(pathname)) {
    return 'Customer Details'
  }
  if (/^\/super-admin\/inventory\/[^/]+$/.test(pathname)) {
    return 'Inventory Details'
  }
  if (/^\/super-admin\/pipeline-transparency\/[^/]+$/.test(pathname)) {
    return 'Lead Details'
  }
  if (/^\/super-admin\/negotiation-control\/[^/]+$/.test(pathname)) {
    return 'Negotiation Limits'
  }
  if (/^\/super-admin\/deal-handoffs\/[^/]+$/.test(pathname)) {
    return 'Deal Handoff'
  }
  if (/^\/super-admin\/trust\/[^/]+$/.test(pathname) || /^\/dealership\/trust\/[^/]+$/.test(pathname)) {
    return 'Invoice proof'
  }
  const item = findNavItemByPath(pathname, role)
  if (item) return item.title
  if (pathname === '/profile') return 'Profile'
  if (pathname === '/settings') return 'Settings'
  if (pathname === '/access-denied') return 'Access Restricted'
  return 'Model 31'
}

export function buildBreadcrumbs(pathname, role) {
  if (pathname === '/profile') {
    return [{ label: 'Profile', path: '/profile' }]
  }
  if (pathname === '/settings') {
    return [{ label: 'Settings', path: '/settings' }]
  }
  if (pathname === '/access-denied') {
    return [{ label: 'Access Restricted', path: '/access-denied' }]
  }

  const dealershipDetailMatch = pathname.match(
    /^\/super-admin\/dealerships\/([^/]+)$/,
  )
  if (dealershipDetailMatch) {
    const dashboard = getNavForRole(role).find((nav) =>
      nav.path.endsWith('/dashboard'),
    )
    const crumbs = []
    if (dashboard) {
      crumbs.push({ label: 'Dashboard', path: dashboard.path })
    }
    crumbs.push({
      label: 'Dealerships',
      path: '/super-admin/dealerships',
    })
    crumbs.push({ label: 'Dealership Details', path: pathname })
    return crumbs
  }

  const leadDetailMatch = pathname.match(/^\/super-admin\/leads\/([^/]+)$/)
  if (leadDetailMatch) {
    const dashboard = getNavForRole(role).find((nav) =>
      nav.path.endsWith('/dashboard'),
    )
    const crumbs = []
    if (dashboard) {
      crumbs.push({ label: 'Dashboard', path: dashboard.path })
    }
    crumbs.push({ label: 'Leads', path: '/super-admin/leads' })
    crumbs.push({ label: 'Lead Details', path: pathname })
    return crumbs
  }

  const spLeadDetailMatch = pathname.match(/^\/salesperson\/leads\/([^/]+)$/)
  if (spLeadDetailMatch) {
    const crumbs = [
      { label: 'My Leads', path: '/salesperson/leads' },
      { label: 'Lead Details', path: pathname },
    ]
    return crumbs
  }

  const spApptDetailMatch = pathname.match(
    /^\/salesperson\/appointments\/([^/]+)$/,
  )
  if (spApptDetailMatch) {
    return [
      { label: 'Appointments', path: '/salesperson/appointments' },
      { label: 'Appointment Details', path: pathname },
    ]
  }

  const spScriptDetailMatch = pathname.match(/^\/salesperson\/scripts\/([^/]+)$/)
  if (spScriptDetailMatch) {
    return [
      { label: 'Scripts', path: '/salesperson/scripts' },
      { label: 'Script Details', path: pathname },
    ]
  }

  const marketingContentCreate = pathname === '/marketing/content/create'
  if (marketingContentCreate) {
    return [
      { label: 'Sales Scripts', path: '/marketing/content' },
      { label: 'Create Sales Script', path: pathname },
    ]
  }

  const marketingContentDetail = pathname.match(/^\/marketing\/content\/([^/]+)$/)
  if (marketingContentDetail) {
    return [
      { label: 'Sales Scripts', path: '/marketing/content' },
      { label: 'Script Details', path: pathname },
    ]
  }

  const marketingCampaignDetail = pathname.match(
    /^\/marketing\/campaigns\/([^/]+)$/,
  )
  if (marketingCampaignDetail) {
    return [
      { label: 'Campaigns', path: '/marketing/campaigns' },
      { label: 'Campaign Details', path: pathname },
    ]
  }

  const crmDetailMatch = pathname.match(
    /^\/super-admin\/crm-integrations\/([^/]+)$/,
  )
  if (crmDetailMatch) {
    return [
      { label: 'CRM Integrations', path: '/super-admin/crm-integrations' },
      { label: 'CRM Connection Details', path: pathname },
    ]
  }

  const customerDetailMatch = pathname.match(
    /^\/super-admin\/customer-identity\/([^/]+)$/,
  )
  if (customerDetailMatch) {
    return [
      { label: 'Customer Identity', path: '/super-admin/customer-identity' },
      { label: 'Customer Details', path: pathname },
    ]
  }

  const inventoryDetailMatch = pathname.match(
    /^\/super-admin\/inventory\/([^/]+)$/,
  )
  if (inventoryDetailMatch) {
    return [
      { label: 'Inventory', path: '/super-admin/inventory' },
      { label: 'Inventory Details', path: pathname },
    ]
  }

  const pipelineLeadMatch = pathname.match(
    /^\/super-admin\/pipeline-transparency\/([^/]+)$/,
  )
  if (pipelineLeadMatch) {
    return [
      { label: 'Pipeline Transparency', path: '/super-admin/pipeline-transparency' },
      { label: 'Lead Details', path: pathname },
    ]
  }

  const negotiationLimitMatch = pathname.match(
    /^\/super-admin\/negotiation-control\/([^/]+)$/,
  )
  if (negotiationLimitMatch) {
    return [
      { label: 'Negotiation Control', path: '/super-admin/negotiation-control' },
      { label: 'Negotiation Limits', path: pathname },
    ]
  }

  const dealHandoffMatch = pathname.match(
    /^\/super-admin\/deal-handoffs\/([^/]+)$/,
  )
  if (dealHandoffMatch) {
    return [
      { label: 'Deal Handoffs', path: '/super-admin/deal-handoffs' },
      { label: 'Deal Handoff', path: pathname },
    ]
  }

  if (/^\/super-admin\/trust\/[^/]+$/.test(pathname)) {
    return [
      { label: 'Trust Portal', path: '/super-admin/trust' },
      { label: 'Invoice proof', path: pathname },
    ]
  }

  if (/^\/dealership\/trust\/[^/]+$/.test(pathname)) {
    return [
      { label: 'Trust Portal', path: '/dealership/trust' },
      { label: 'Invoice proof', path: pathname },
    ]
  }

  const item = findNavItemByPath(pathname, role)
  if (!item) {
    return [{ label: 'Page', path: pathname }]
  }

  const dashboard = getNavForRole(role).find((nav) =>
    nav.path.endsWith('/dashboard'),
  )

  if (item.path.endsWith('/dashboard')) {
    return [{ label: item.label, path: item.path }]
  }

  const crumbs = []
  if (dashboard) {
    crumbs.push({ label: 'Dashboard', path: dashboard.path })
  }
  crumbs.push({ label: item.label, path: item.path })
  return crumbs
}
