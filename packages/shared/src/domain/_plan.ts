/** Supported subscription plan identifiers. */
export const PLAN = {
  FREE: "free",
  PRO: "pro",
} as const;

/** Limits assigned to each subscription plan. */
export const PLAN_LIMITS = {
  [PLAN.FREE]: {
    MAX_ACTIVE_PROJECTS: 3,
    MAX_TASKS_PER_PROJECT: 100,
    MAX_USERS: 3,
  },
  [PLAN.PRO]: {
    MAX_ACTIVE_PROJECTS: 100,
    MAX_TASKS_PER_PROJECT: 2500,
    MAX_USERS: 125,
  },
} as const;

export type Plan = (typeof PLAN)[keyof typeof PLAN];
