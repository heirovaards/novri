// The polarity is inverted on purpose: demo mode is the default, and setting `demo` in the
// environment is what opts out of it. Any value counts as set, the empty string included, so a
// deployment turns demo mode off by defining the variable rather than by giving it a value.
export function isDemoMode(): boolean {
  return process.env.demo === undefined;
}
