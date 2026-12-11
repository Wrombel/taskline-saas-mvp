export type UserNotFoundError = { readonly _tag: "UserNotFoundError"; readonly email: string; readonly message: string };

export const createUserNotFoundError = (email: string): UserNotFoundError => ({
  _tag: "UserNotFoundError",
  email,
  message: `User with email ${email} was not found.`,
});
