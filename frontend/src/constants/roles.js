/**
 * Role constants — single source of truth for role IDs across the frontend.
 *
 * Matches the backend:  null = Employee,  1 = Technician,  2 = Admin
 *
 * Usage:
 *   import { ROLES, getRoleName, isStaff, isAdmin } from '../constants/roles';
 *   if (user.role_id === ROLES.ADMIN) { ... }
 */

export const ROLES = {
  EMPLOYEE:   null,
  TECHNICIAN: 1,
  ADMIN:      2,
};

const ROLE_LABELS = {
  [null]: 'Employee',
  [1]:    'Technician',
  [2]:    'Admin',
};

/** Returns a human-readable role name for any role_id value. */
export const getRoleName = (roleId) => ROLE_LABELS[roleId] ?? 'Employee';

/** True for both Technicians and Admins — i.e. IT staff who can work tickets. */
export const isStaff = (user) =>
  user?.role_id === ROLES.TECHNICIAN || user?.role_id === ROLES.ADMIN;

/** True only for Admins — i.e. users with user-management permissions. */
export const isAdmin = (user) => user?.role_id === ROLES.ADMIN;

/** True for plain Employees (no IT role assigned). */
export const isEmployee = (user) => user?.role_id == null;
