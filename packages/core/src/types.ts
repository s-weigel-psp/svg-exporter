/**
 * Shared types for Phase 3 token extraction + customization.
 * See .planning/phases/03-platform-adapter-color-customization-persistence/03-RESEARCH.md Pattern 1.
 */

export type TokenKind = 'css-var' | 'named-class' | 'inline-attr' | 'style-literal';

export type TokenSource =
  | { kind: 'css-var'; varName: string }
  | { kind: 'named-class'; className: string; attr: 'fill' | 'stroke' }
  | { kind: 'inline-attr'; selector: string; attr: 'fill' | 'stroke' }
  | { kind: 'style-literal'; selector: string; attr: 'fill' | 'stroke' };

export interface Token {
  id: string;
  label: string;
  kind: TokenKind;
  tier: 'default' | 'advanced';
  originalValue: string;
  source: TokenSource;
}

export interface TokenSet {
  default: Token[];
  advanced: Token[];
}
