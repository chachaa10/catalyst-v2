const dateOnly = /^\d{4}-\d{2}-\d{2}$/u;

const manilaDate = new Intl.DateTimeFormat("en-PH", {
  day: "numeric",
  month: "short",
  timeZone: "Asia/Manila",
  year: "numeric",
});

const manilaDateTime = new Intl.DateTimeFormat("en-PH", {
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  month: "short",
  timeZone: "Asia/Manila",
  year: "numeric",
});

export const formatStudentDate = (value: string | null | undefined) => {
  if (value === null || value === undefined || value.length === 0) {
    return "Not set";
  }

  if (dateOnly.test(value)) {
    const [year = 0, month = 1, day = 1] = value.split("-").map(Number);

    return manilaDate.format(new Date(Date.UTC(year, month - 1, day)));
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not set";
  }

  return manilaDate.format(date);
};

export const formatStudentDateTime = (value: string | null | undefined) => {
  if (value === null || value === undefined || value.length === 0) {
    return "Not set";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not set";
  }

  return manilaDateTime.format(date);
};

export const formatStudentMinutes = (minutes: number | null | undefined) => {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) {
    return "Not recorded";
  }

  const whole = Math.max(0, Math.round(minutes));
  const hours = Math.floor(whole / 60);
  const rest = whole % 60;

  if (hours === 0) {
    return `${rest} min`;
  }

  if (rest === 0) {
    return `${hours} h`;
  }

  return `${hours} h ${rest} min`;
};

export const studentMinutesProgress = (
  recorded: number | null | undefined,
  target: number | null | undefined
) => {
  if (
    recorded === null ||
    recorded === undefined ||
    target === null ||
    target === undefined ||
    target <= 0
  ) {
    return null;
  }

  const remaining = Math.max(0, target - recorded);

  const percent = Math.min(
    100,
    Math.max(0, Math.round((recorded / target) * 100))
  );

  return { percent, remaining };
};

export const studentStatusLabel = (value: string | null | undefined) => {
  if (value === null || value === undefined || value.length === 0) {
    return "Not set";
  }

  const spaced = value.replaceAll(/[_-]+/gu, " ").trim().toLowerCase();

  if (spaced.length === 0) {
    return "Not set";
  }

  return `${spaced.charAt(0).toUpperCase()}${spaced.slice(1)}`;
};

export const studentGreeting = (now: Date = new Date()) => {
  const hour = Number(
    new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      hour12: false,
      timeZone: "Asia/Manila",
    }).format(now)
  );

  if (hour < 12) {
    return "Good morning";
  }

  if (hour < 18) {
    return "Good afternoon";
  }

  return "Good evening";
};
