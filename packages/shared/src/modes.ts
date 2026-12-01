/** Work modes: one login, one mode at a time. Which modes a person can switch to, and which "apply" rows they may see. */
export type AppMode = 'customer' | 'courier' | 'chef';

export interface ModeInput {
  roles: string[];
  isMerchant?: boolean;
  isStaff?: boolean;
  /** application status; null = never applied, undefined = not known yet (loading or failed) */
  courierStatus?: string | null;
  chefStatus?: string | null;
}

export interface ModeRules {
  modes: AppMode[];
  /** applications under way */
  pending: { kind: 'courier' | 'chef'; status: string }[];
  /** "Work with Gutad": only for people with no work role and no application */
  pitch: boolean;
}

export function modeRules(i: ModeInput): ModeRules {
  const courier = i.roles.includes('DRIVER') || i.courierStatus === 'APPROVED';
  const chef = i.roles.includes('CHEF') || i.chefStatus === 'APPROVED';
  const pending: ModeRules['pending'] = [];
  if (!courier && i.courierStatus) pending.push({ kind: 'courier', status: i.courierStatus });
  if (!chef && i.chefStatus) pending.push({ kind: 'chef', status: i.chefStatus });
  return {
    modes: ['customer', ...(courier ? ['courier' as const] : []), ...(chef ? ['chef' as const] : [])],
    pending,
    // an unknown status never shows a pitch: no flash of "apply" for somebody who already did
    pitch: !courier && !chef && !i.isMerchant && !i.isStaff && i.courierStatus === null && i.chefStatus === null,
  };
}
