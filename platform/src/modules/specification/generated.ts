/* Generated from schemas/1.2 by `npm run generate:types`. Do not edit. */

/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "SchemaVersion".
 */
export type SchemaVersion = "1.2.0";
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "Timestamp".
 */
export type Timestamp = string;
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "SemVer".
 */
export type SemVer = string;
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "LifecycleStatus".
 */
export type LifecycleStatus = "draft" | "review" | "stable" | "deprecated";
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "TokenValue".
 */
export type TokenValue =
  | ColorValue
  | DimensionValue
  | DurationValue
  | FontFamilyValue
  | FontWeightValue
  | CubicBezierValue
  | NumberValue
  | ShadowValue
  | TypographyValue
  | BorderValue
  | TokenAlias;
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "FontFamilyValue".
 */
export type FontFamilyValue = string | [string, ...string[]];
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "FontWeightValue".
 */
export type FontWeightValue =
  | number
  | (
      | "thin"
      | "hairline"
      | "extra-light"
      | "ultra-light"
      | "light"
      | "normal"
      | "regular"
      | "book"
      | "medium"
      | "semi-bold"
      | "demi-bold"
      | "bold"
      | "extra-bold"
      | "ultra-bold"
      | "black"
      | "heavy"
      | "extra-black"
      | "ultra-black"
    );
/**
 * @minItems 4
 * @maxItems 4
 *
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "CubicBezierValue".
 */
export type CubicBezierValue = [number, number, number, number];
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "NumberValue".
 */
export type NumberValue = number;
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "ComponentProperty".
 */
export type ComponentProperty = BooleanProperty | StringProperty | NumberProperty | EnumProperty;
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "PropertyValue".
 */
export type PropertyValue = string | number | boolean;
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "TokenType".
 */
export type TokenType =
  | "color"
  | "dimension"
  | "duration"
  | "fontFamily"
  | "fontWeight"
  | "cubicBezier"
  | "number"
  | "shadow"
  | "typography"
  | "border";

export interface SchemaRoot {
  bundle: Bundle;
}
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "Bundle".
 */
export interface Bundle {
  schemaVersion: SchemaVersion;
  kind: "Bundle";
  workspace: Workspace;
  designSystems: DesignSystem[];
  tokenCollections: TokenCollection[];
  components: Component[];
  /**
   * @maxItems 100
   */
  brands?: Brand[];
  /**
   * @maxItems 5000
   */
  reviews?: HumanReview[];
}
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "Workspace".
 */
export interface Workspace {
  schemaVersion: SchemaVersion;
  kind: "Workspace";
  id: string;
  name: string;
  revision: number;
  updatedAt: Timestamp;
  designSystemIds: string[];
  description?: string;
}
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "DesignSystem".
 */
export interface DesignSystem {
  schemaVersion: SchemaVersion;
  kind: "DesignSystem";
  id: string;
  name: string;
  version: SemVer;
  status: LifecycleStatus;
  description?: string;
  tokenCollectionIds: string[];
  componentIds: string[];
  cssPrefix?: string;
}
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "TokenCollection".
 */
export interface TokenCollection {
  schemaVersion: SchemaVersion;
  kind: "TokenCollection";
  id: string;
  name: string;
  version: SemVer;
  description?: string;
  category: "color" | "typography" | "spacing" | "radius" | "border" | "elevation" | "breakpoint" | "motion" | "mixed";
  /**
   * @minItems 1
   */
  modes: [TokenMode, ...TokenMode[]];
  defaultModeId: string;
  tokens: Token[];
}
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "TokenMode".
 */
export interface TokenMode {
  id: string;
  name: string;
}
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "Token".
 */
export interface Token {
  id: string;
  /**
   * @minItems 1
   * @maxItems 8
   */
  path: [string, ...string[]];
  type:
    | "color"
    | "dimension"
    | "duration"
    | "fontFamily"
    | "fontWeight"
    | "cubicBezier"
    | "number"
    | "shadow"
    | "typography"
    | "border";
  description?: string;
  since: SemVer;
  deprecated?: Deprecation;
  values: {
    [k: string]: TokenValue;
  };
  tier?: "global" | "semantic" | "component";
}
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "Deprecation".
 */
export interface Deprecation {
  since: SemVer;
  reason: string;
  replacedById?: string;
}
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "ColorValue".
 */
export interface ColorValue {
  colorSpace:
    | "srgb"
    | "srgb-linear"
    | "display-p3"
    | "a98-rgb"
    | "prophoto-rgb"
    | "rec2020"
    | "hsl"
    | "hwb"
    | "lab"
    | "lch"
    | "oklab"
    | "oklch"
    | "xyz-d65"
    | "xyz-d50";
  /**
   * @minItems 3
   * @maxItems 3
   */
  components: [number | "none", number | "none", number | "none", ...(number | "none")[]];
  alpha?: number;
  hex?: string;
}
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "DimensionValue".
 */
export interface DimensionValue {
  value: number;
  unit: "px" | "rem";
}
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "DurationValue".
 */
export interface DurationValue {
  value: number;
  unit: "ms" | "s";
}
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "ShadowValue".
 */
export interface ShadowValue {
  color: ColorValue;
  offsetX: DimensionValue;
  offsetY: DimensionValue;
  blur: DimensionValue;
  spread: DimensionValue;
  inset?: boolean;
}
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "TypographyValue".
 */
export interface TypographyValue {
  fontFamily: FontFamilyValue;
  fontSize: DimensionValue;
  fontWeight: FontWeightValue;
  letterSpacing: DimensionValue;
  lineHeight: number;
}
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "BorderValue".
 */
export interface BorderValue {
  color: ColorValue;
  width: DimensionValue;
  style: "solid" | "dashed" | "dotted" | "double" | "groove" | "ridge" | "outset" | "inset";
}
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "TokenAlias".
 */
export interface TokenAlias {
  ref: string;
}
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "Component".
 */
export interface Component {
  schemaVersion: SchemaVersion;
  kind: "Component";
  id: string;
  name: string;
  version: SemVer;
  status: LifecycleStatus;
  category: "actions" | "forms" | "layout" | "navigation" | "feedback" | "overlay" | "data-display";
  description: string;
  metadata: ComponentMetadata;
  deprecated?: Deprecation;
  /**
   * @minItems 1
   */
  anatomy: [AnatomyPart, ...AnatomyPart[]];
  properties: ComponentProperty[];
  variants: ComponentVariant[];
  states: ComponentState[];
  slots: ComponentSlot[];
  events: ComponentEvent[];
  styles: TokenBinding[];
  accessibility: ComponentAccessibility;
  responsive: ResponsiveRule[];
  implementations: ComponentImplementation[];
  dependencies: ComponentDependency[];
  documentation: ComponentDocumentation;
}
export interface ComponentMetadata {
  createdAt: Timestamp;
  updatedAt: Timestamp;
  tags: string[];
}
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "AnatomyPart".
 */
export interface AnatomyPart {
  id: string;
  name: string;
  description: string;
  required: boolean;
  parentId?: string;
  element?: "box" | "text" | "heading" | "icon" | "input" | "checkbox" | "radio" | "select" | "list";
  layout?: "row" | "column";
  itemsPropertyId?: string;
}
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "BooleanProperty".
 */
export interface BooleanProperty {
  id: string;
  name: string;
  description: string;
  required: boolean;
  since: SemVer;
  deprecated?: Deprecation;
  type: "boolean";
  default?: boolean;
}
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "StringProperty".
 */
export interface StringProperty {
  id: string;
  name: string;
  description: string;
  required: boolean;
  since: SemVer;
  deprecated?: Deprecation;
  type: "string";
  default?: string;
}
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "NumberProperty".
 */
export interface NumberProperty {
  id: string;
  name: string;
  description: string;
  required: boolean;
  since: SemVer;
  deprecated?: Deprecation;
  type: "number";
  default?: number;
  minimum?: number;
  maximum?: number;
}
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "EnumProperty".
 */
export interface EnumProperty {
  id: string;
  name: string;
  description: string;
  required: boolean;
  since: SemVer;
  deprecated?: Deprecation;
  type: "enum";
  default?: string;
  /**
   * @minItems 1
   */
  allowedValues: [AllowedValue, ...AllowedValue[]];
}
export interface AllowedValue {
  value: string;
  description?: string;
}
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "ComponentVariant".
 */
export interface ComponentVariant {
  id: string;
  name: string;
  propertyId: string;
  /**
   * @minItems 1
   */
  options: [VariantOption, ...VariantOption[]];
  since: SemVer;
}
export interface VariantOption {
  value: string;
  description?: string;
  styles: TokenBinding[];
}
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "TokenBinding".
 */
export interface TokenBinding {
  partId: string;
  property:
    | "background-color"
    | "color"
    | "border-color"
    | "outline-color"
    | "padding-inline"
    | "padding-block"
    | "gap"
    | "border-radius"
    | "border-width"
    | "outline-width"
    | "outline-offset"
    | "min-height"
    | "min-width"
    | "width"
    | "font-family"
    | "font-weight"
    | "font-size"
    | "line-height"
    | "typography"
    | "box-shadow"
    | "transition-duration"
    | "transition-timing-function";
  tokenId: string;
}
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "ComponentState".
 */
export interface ComponentState {
  id: string;
  name:
    | "default"
    | "hover"
    | "focus-visible"
    | "active"
    | "disabled"
    | "loading"
    | "invalid"
    | "selected"
    | "checked"
    | "expanded"
    | "read-only";
  description: string;
  trigger: "interaction" | "property";
  propertyId?: string;
  styles: TokenBinding[];
}
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "ComponentSlot".
 */
export interface ComponentSlot {
  id: string;
  name: string;
  partId: string;
  required: boolean;
  description: string;
  /**
   * @minItems 1
   */
  accepts: ["text" | "icon" | "component", ...("text" | "icon" | "component")[]];
  allowedComponentIds?: string[];
}
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "ComponentEvent".
 */
export interface ComponentEvent {
  id: string;
  name: string;
  description: string;
  payload: PayloadField[];
  suppressedInStateIds?: string[];
}
export interface PayloadField {
  name: string;
  type: "string" | "number" | "boolean";
}
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "ComponentAccessibility".
 */
export interface ComponentAccessibility {
  id: string;
  role: string;
  nameSource: string;
  keyboard: KeyboardInteraction[];
  focus: string;
  requirements: AccessibilityRequirement[];
  contrastPairs: ContrastPair[];
  announcements: Announcement[];
}
export interface KeyboardInteraction {
  /**
   * @minItems 1
   */
  keys: [string, ...string[]];
  action: string;
}
export interface AccessibilityRequirement {
  criterion: string;
  description: string;
}
export interface ContrastPair {
  foregroundTokenId: string;
  backgroundTokenId: string;
  minRatio: number;
  context: string;
}
export interface Announcement {
  stateId: string;
  politeness: "polite" | "assertive";
  message: string;
}
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "ResponsiveRule".
 */
export interface ResponsiveRule {
  maxWidth?: number;
  minWidth?: number;
  description: string;
  styles: TokenBinding[];
}
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "ComponentImplementation".
 */
export interface ComponentImplementation {
  id: string;
  framework: "react" | "vue" | "web-component" | "angular";
  status: "planned" | "experimental" | "available";
  exportName: string;
  importPath?: string;
  propMap?: {
    [k: string]: string;
  };
}
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "ComponentDependency".
 */
export interface ComponentDependency {
  id: string;
  componentId: string;
  range: string;
  kind: "required" | "optional";
}
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "ComponentDocumentation".
 */
export interface ComponentDocumentation {
  id: string;
  summary: string;
  whenToUse: string[];
  whenNotToUse: string[];
  do: string[];
  dont: string[];
  antiPatterns: AntiPattern[];
  examples: ComponentExample[];
  supplementary?: string;
}
export interface AntiPattern {
  title: string;
  problem: string;
  instead: string;
}
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "ComponentExample".
 */
export interface ComponentExample {
  id: string;
  title: string;
  description?: string;
  props: {
    [k: string]: PropertyValue;
  };
  slots: {
    [k: string]: string;
  };
}
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "Brand".
 */
export interface Brand {
  id: string;
  name: string;
  description?: string;
  parentId?: string;
  overrides: BrandTokenOverride[];
  variants: BrandVariant[];
}
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "BrandTokenOverride".
 */
export interface BrandTokenOverride {
  tokenId: string;
  values: {
    [k: string]: TokenValue;
  };
}
/**
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "BrandVariant".
 */
export interface BrandVariant {
  componentId: string;
  variant: ComponentVariant;
}
/**
 * A person's judgement. Automated checks never create one.
 *
 * This interface was referenced by `SchemaRoot`'s JSON-Schema
 * via the `definition` "HumanReview".
 */
export interface HumanReview {
  id: string;
  componentId: string;
  kind: "accessibility" | "design" | "content";
  result: "passed" | "failed";
  reviewer: string;
  at: Timestamp;
  fingerprint: string;
  notes?: string;
}
