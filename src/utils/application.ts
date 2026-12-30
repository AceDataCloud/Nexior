import { IApplication, IApplicationScope, IApplicationType } from '@/models';

/**
 * Get is application expired
 * @param application
 * @returns boolean
 */
export function isApplicationExpired(application: IApplication) {
  if (!application?.expired_at) {
    return false;
  }
  try {
    const expiredAt = new Date(application?.expired_at);
    return expiredAt < new Date();
  } catch (error) {
    return false;
  }
}

/**
 * Get is application has balance
 * @param application
 * @returns boolean
 */
export function isApplicationExhausted(application: IApplication) {
  return application?.remaining_amount && application?.remaining_amount < 0;
}

/**
 * Get is application is valid, has balance and not expired
 * @param application
 * @returns boolean
 */
export function isApplicationUsable(application: IApplication | undefined): boolean {
  if (!application) {
    return false;
  }
  const isExhausted = isApplicationExhausted(application);
  const isExpired = isApplicationExpired(application);
  return !isExhausted && !isExpired;
}

/**
 * get final application from applications
 *
 * If the user already has a `currentApplication` (either restored from
 * localStorage on a page reload, or just-selected via the wallet dialog),
 * we keep it as long as it still exists in the freshly-fetched list —
 * regardless of whether it's expired or exhausted. The previous behaviour
 * silently re-ran the auto-pick on every page load, which meant a user
 * who explicitly selected a Period package that later expired (or one
 * with depleted credits) would see their choice replaced by a different
 * package on every refresh — see https://github.com/AceDataCloud/Nexior
 * issue: "wallet selection doesn't stick after refresh".
 *
 * The auto-fallback (global > individual, period > usage) only runs when
 * there is no current selection, or when the previously-selected
 * application has been deleted server-side.
 *
 * @param applications full list of applications visible to the user
 * @param currentApplication the persisted / freshly-selected one, if any
 * @returns application
 */
export function getFinalApplication(
  applications: IApplication[],
  currentApplication?: IApplication
): IApplication | undefined {
  if (currentApplication) {
    const fresh = applications?.find((app) => app.id === currentApplication.id);
    if (fresh) {
      // The previously-selected app still exists. Return the FRESH copy
      // from the just-fetched list (not `currentApplication` itself), so
      // mutable fields like `remaining_amount` / `used_amount` /
      // `expired_at` reflect server truth instead of a stale persisted
      // snapshot.
      return fresh;
    }
  }
  // check if there is any application with 'Global' scope and 'Period' type, if yes, use it
  const application1 = applications?.find(
    (application) => application.scope === IApplicationScope.GLOBAL && application.type === IApplicationType.PERIOD
  );
  if (isApplicationUsable(application1)) {
    return application1;
  }
  // check if there is any application with 'Global' scope and 'Usage' type, if yes, use it
  const application2 = applications?.find(
    (application) => application.scope === IApplicationScope.GLOBAL && application.type === IApplicationType.USAGE
  );
  if (isApplicationUsable(application2)) {
    return application2;
  }
  // check if there is any application with 'Period' type, if yes, use it
  const application3 = applications?.find(
    (application) =>
      (application.scope === IApplicationScope.INDIVIDUAL && application?.type) === IApplicationType.PERIOD
  );
  if (isApplicationUsable(application3)) {
    return application3;
  }
  // check if there is any application with 'Usage' type, if yes, use it
  const application4 = applications?.find(
    (application) =>
      (application.scope === IApplicationScope.INDIVIDUAL && application?.type) === IApplicationType.USAGE
  );
  if (isApplicationUsable(application4)) {
    return application4;
  }
  return application1 || application2 || application3 || application4;
}
