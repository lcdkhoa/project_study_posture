// Below this, gravity points mostly out of the screen (phone almost flat): the roll is meaningless
const MIN_IN_PLANE_GRAVITY = 3; // m/s^2

/**
 * How far (degrees, signed, in (-45, 45]) the phone is rolled away from standing straight,
 * from the gravity components in the screen plane (`accelerationIncludingGravity.x/.y`).
 * Portrait, upside down and both landscape orientations all count as straight: the roll is
 * measured from the nearest device axis. The sign differs between Android and iOS; callers
 * only compare the absolute value.
 */
export function rollFromGravity(ax: number, ay: number): number | undefined {
  if (!Number.isFinite(ax) || !Number.isFinite(ay) || Math.hypot(ax, ay) < MIN_IN_PLANE_GRAVITY) return undefined;
  const angle = (Math.atan2(ax, ay) * 180) / Math.PI;
  return angle - 90 * Math.ceil(angle / 90 - 0.5);
}
