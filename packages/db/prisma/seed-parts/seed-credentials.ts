import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";
import { PassThrough } from "node:stream";

export interface SeedCredentials {
  adminEmail: string;
  adminPassword: string;
}

const defaultAdminEmail = "catalyst.jobportal@gmail.com";
const emailPattern = /^[^@\s]+@[^@\s]+\.[^@\s]+$/u;
const maxEmailLength = 254;

const passwordProblem = (value: string) => {
  if (value.length < 8 || value.length > 128) {
    return "Use a password from 8 to 128 characters.";
  }

  if (!/[0-9]/u.test(value)) {
    return "Add at least one number.";
  }

  if (!/[^A-Za-z0-9\s]/u.test(value)) {
    return "Add at least one symbol.";
  }

  return null;
};

export const promptSeedCredentials = async () => {
  const output = new PassThrough();
  let visible = true;

  output.setEncoding("utf-8");
  output.on("data", (chunk: string) => {
    if (visible) {
      stdout.write(chunk);
    }
  });

  const readline = createInterface({
    input: stdin,
    output,
    terminal: stdin.isTTY,
  });

  const lines = readline[Symbol.asyncIterator]();

  const nextLine = async (prompt: string, hidden = false) => {
    stdout.write(prompt);
    visible = !hidden;

    const result = await lines.next();

    visible = true;

    if (hidden) {
      stdout.write("\n");
    }

    if (result.done === true) {
      throw new Error("Seed input ended before credentials were provided.");
    }

    return result.value;
  };

  const askEmail = async () => {
    const line = await nextLine(`Admin email [${defaultAdminEmail}]: `);
    const entered = line.trim();

    const email =
      entered.length === 0 ? defaultAdminEmail : entered.toLowerCase();

    if (emailPattern.test(email) && email.length <= maxEmailLength) {
      return email;
    }

    stdout.write("Enter a valid email address.\n");

    return await askEmail();
  };

  const askPassword = async (message?: string) => {
    if (message !== undefined) {
      stdout.write(`${message}\n`);
    }

    const password = await nextLine("Admin password (input hidden): ", true);
    const problem = passwordProblem(password);

    if (problem === null) {
      return password;
    }

    return await askPassword(problem);
  };

  try {
    stdout.write("Enter the seed Admin email and password.\n");

    const adminEmail = await askEmail();
    const adminPassword = await askPassword();

    return { adminEmail, adminPassword };
  } finally {
    readline.close();
    output.end();
  }
};
