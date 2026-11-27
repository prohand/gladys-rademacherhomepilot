// -----------------------------------------------------------------------------
// Small helpers shared by the device modules.
// -----------------------------------------------------------------------------

/** A finite number clamped to [min, max], or null when it is not a number. */
export function clampNumber(value, min, max) {
  const number = Number(value);
  if (value === null || value === undefined || value === '' || !Number.isFinite(number)) {
    return null;
  }
  return Math.min(max, Math.max(min, number));
}

/** 1/0 from the many ways HomePilot says yes: true, "true", 1, "1". */
export function toBinary(value) {
  return value === true || value === 1 || value === '1' || value === 'true' ? 1 : 0;
}

/** The `statusesMap` of an actuator state, `{}` when there is none. */
export function statuses(state) {
  return state?.statusesMap ?? {};
}

/** The `readings` of a sensor state, `{}` when there is none. */
export function readings(state) {
  return state?.readings ?? {};
}

/**
 * The columns every Gladys feature needs (NOT NULL in Gladys): a feature
 * missing one fails the creation of the device when the user clicks "Add".
 */
export function feature(ids, key, fields) {
  return {
    external_id: ids.feature(key),
    read_only: true,
    has_feedback: false,
    keep_history: true,
    ...fields,
  };
}
