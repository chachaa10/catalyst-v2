export interface FrontendRoleLayout {
  readonly serverRole: string | null;
  readonly shell: string;
}

export declare const frontendWebLibPrefix: string;

export declare const frontendLayerPrefixes: {
  readonly navigation: string;
  readonly shared: string;
  readonly shell: string;
};

export declare const frontendServerLayerPrefix: string;

export declare const frontendForbiddenLayerPrefixes: readonly string[];

export declare const frontendShellTypesPath: string;

export declare const frontendLegacyPrefix: string;

export declare const frontendLegacyExactFiles: readonly string[];

export declare const frontendRoleLayouts: {
  readonly admin: FrontendRoleLayout;
  readonly adviser: FrontendRoleLayout;
  readonly auditor: FrontendRoleLayout;
  readonly "company-representative": FrontendRoleLayout;
  readonly student: FrontendRoleLayout;
};

export declare const frontendRoleServerDirectories: readonly string[];
