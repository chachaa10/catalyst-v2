import type { Database } from "@db/index";

interface SkillAliasEntry {
  readonly alias: string;
  readonly skillSlug: string;
  readonly terms: readonly string[];
}

export const logMinimumSeedData = async (
  prisma: Database,
  log: (message: string) => void,
  aliases: readonly SkillAliasEntry[]
) => {
  const [
    users,
    institutions,
    programs,
    requirements,
    skills,
    featureFlags,
    systemSettings,
  ] = await Promise.all([
    prisma.orm.public.User.where({})
      .orderBy((row) => row.id.asc())
      .all(),
    prisma.orm.public.Institution.where({})
      .orderBy((row) => row.id.asc())
      .all(),
    prisma.orm.public.Program.where({})
      .orderBy((row) => row.id.asc())
      .all(),
    prisma.orm.public.Requirement.where({})
      .orderBy((row) => row.id.asc())
      .all(),
    prisma.orm.public.Skill.where({})
      .orderBy((row) => row.id.asc())
      .all(),
    prisma.orm.public.FeatureFlag.where({})
      .orderBy((row) => row.flagKey.asc())
      .all(),
    prisma.orm.public.SystemSetting.where({})
      .orderBy((row) => row.settingKey.asc())
      .all(),
  ]);

  for (const user of users) {
    log(
      `Seeded admin: slug=${String(user.slug)} email=${String(user.email)} role=${user.role} status=${user.status} institutionId=${String(user.institutionId ?? "none")}`
    );
  }

  for (const institution of institutions) {
    log(
      `Seeded institution: slug=${String(institution.slug)} name=${String(institution.name)}`
    );
  }

  for (const program of programs) {
    log(
      `Seeded program: slug=${String(program.slug)} abbreviation=${String(program.abbreviation)} name=${String(program.name)} major=${String(program.major ?? "none")} ojtStartYear=${String(program.ojtStartYear)} requiredHours=${String(program.requiredHoursDefault)}`
    );
  }

  for (const requirement of requirements) {
    log(
      `Seeded requirement: slug=${String(requirement.slug)} name=${String(requirement.name)} stage=${requirement.stage} frequency=${requirement.frequency} required=${String(requirement.isRequired)} status=${requirement.status}`
    );
  }

  for (const skill of skills) {
    log(`Seeded skill: slug=${String(skill.slug)} name=${String(skill.name)}`);
  }

  for (const alias of aliases) {
    log(
      `Seeded skill alias: alias=${alias.alias} skillSlug=${alias.skillSlug} terms=${alias.terms.join(",")}`
    );
  }

  for (const flag of featureFlags) {
    log(
      `Seeded feature flag: flagKey=${String(flag.flagKey)} enabled=${flag.enabled} description=${flag.description ?? ""}`
    );
  }

  for (const setting of systemSettings) {
    log(
      `Seeded system setting: key=${String(setting.settingKey)} value=${JSON.stringify(setting.settingValue)}`
    );
  }

  log(
    `Minimum seed detail: users=${users.length} institutions=${institutions.length} programs=${programs.length} requirements=${requirements.length} skills=${skills.length} aliases=${aliases.length} featureFlags=${featureFlags.length} systemSettings=${systemSettings.length}`
  );
};
