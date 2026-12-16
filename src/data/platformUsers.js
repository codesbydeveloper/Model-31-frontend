export const initialPlatformUsers = [
  {
    id: 'pu_001',
    name: 'Alex Rivera',
    email: 'superadmin@model31.com',
    role: 'Super Admin',
    dealership: 'Model 31 Corporate',
    phone: '(800) 555-0100',
    status: 'Active',
    lastActive: '2026-03-14 09:12',
    createdDate: '2025-01-08',
  },
  {
    id: 'pu_002',
    name: 'Jordan Blake',
    email: 'dealeradmin@model31.com',
    role: 'Dealership Admin',
    dealership: 'Miami Luxury Motors',
    phone: '(305) 555-0142',
    status: 'Active',
    lastActive: '2026-03-14 08:44',
    createdDate: '2025-02-12',
  },
  {
    id: 'pu_003',
    name: 'Casey Morgan',
    email: 'bdcmanager@model31.com',
    role: 'BDC Manager',
    dealership: 'Chicago Auto Group',
    phone: '(312) 555-0198',
    status: 'Active',
    lastActive: '2026-03-14 10:02',
    createdDate: '2025-03-01',
  },
  {
    id: 'pu_004',
    name: 'John Smith',
    email: 'salesperson@model31.com',
    role: 'Salesperson',
    dealership: 'Dallas Premium Motors',
    phone: '(214) 555-0176',
    status: 'Active',
    lastActive: '2026-03-14 07:55',
    createdDate: '2025-04-18',
  },
  {
    id: 'pu_005',
    name: 'Taylor Quinn',
    email: 'marketing@model31.com',
    role: 'Marketing Manager',
    dealership: 'Los Angeles Auto Center',
    phone: '(323) 555-0111',
    status: 'Active',
    lastActive: '2026-03-13 18:21',
    createdDate: '2025-05-09',
  },
  {
    id: 'pu_006',
    name: 'Sam Patel',
    email: 'sam.patel@miamiluxury.example',
    role: 'Salesperson',
    dealership: 'Miami Luxury Motors',
    phone: '(305) 555-0188',
    status: 'Active',
    lastActive: '2026-03-14 09:40',
    createdDate: '2025-06-22',
  },
  {
    id: 'pu_007',
    name: 'Riley Chen',
    email: 'riley.chen@chicagoauto.example',
    role: 'Dealership Admin',
    dealership: 'Chicago Auto Group',
    phone: '(312) 555-0144',
    status: 'Inactive',
    lastActive: '2026-02-28 16:10',
    createdDate: '2025-07-14',
  },
  {
    id: 'pu_008',
    name: 'Morgan Lee',
    email: 'morgan.lee@dallaspremium.example',
    role: 'BDC Manager',
    dealership: 'Dallas Premium Motors',
    phone: '(214) 555-0122',
    status: 'Suspended',
    lastActive: '2026-01-19 11:05',
    createdDate: '2025-08-03',
  },
]

export const USER_ROLES = [
  'Super Admin',
  'Dealership Admin',
  'BDC Manager',
  'Salesperson',
  'Marketing Manager',
  'Service Advisor',
  'Service Manager',
  'Inventory Manager',
]

export const REGISTER_ROLES = USER_ROLES.filter((role) => role !== 'Super Admin')

export const DEALERSHIP_DROPDOWN_ROLES = ['Salesperson', 'Marketing Manager']

export function usesDealershipDropdown(role) {
  return DEALERSHIP_DROPDOWN_ROLES.includes(role)
}

export const USER_STATUSES = ['Active', 'Inactive', 'Suspended']
