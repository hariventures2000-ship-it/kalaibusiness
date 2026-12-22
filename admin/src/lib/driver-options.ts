/** Kinds of driver paper staff can upload, and the statuses a driver can be in. */
export const documentKinds = ["licence", "identity", "address_proof", "badge", "other"] as const;
export const driverStatuses = ["pending_verification", "active", "inactive", "suspended", "rejected"] as const;
export type DriverStatus = (typeof driverStatuses)[number];
