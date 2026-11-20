// The configurable validation thresholds a rule may read (FR-11.5). `ProdiSettings` is loaded
// once per `runEntryRules` call and handed to every rule through `RuleCtx`. These live in
// `src/shared` because both the settings form and the rule engine need them, and `src/shared`
// is the only tree both sides may import.
export type EwmpSksRange = { min: number; max: number };

export type ProdiSettings = {
  ewmpSksRange: EwmpSksRange;
};
