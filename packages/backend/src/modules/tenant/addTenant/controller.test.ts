import type { Request, Response } from "express";
import { errAsync, okAsync } from "neverthrow";
import { describe, expect, it, vi } from "vitest";
import type { UserId } from "@project/shared";
import { createDatabaseError } from "#infrastructure";
import { createTenantLimitReachedError, createTenantSlugAlreadyExistsError } from "../_domain/tenant/tenant.errors.js";
import type { AddTenantHandler } from "./handler.js";
import { createAddTenantController } from "./controller.js";

const makeRequest = (body: unknown, userId?: UserId) =>
  ({ body, auth: userId ? { userId } : undefined }) as Request;

const makeResponse = () => {
  const response = {
    status: vi.fn(),
    json: vi.fn(),
  } as unknown as Response;
  vi.mocked(response.status).mockReturnValue(response);
  return response;
};

describe("addTenant controller", () => {
  it.each([
    ["too short", "ab"],
    ["too long", "a".repeat(64)],
    ["uppercase", "Ada-workspace"],
    ["leading hyphen", "-ada-workspace"],
    ["trailing hyphen", "ada-workspace-"],
    ["unsupported character", "ada_workspace"],
  ])("rejects a slug that is %s", async (_description, slug) => {
    const addTenantHandler = vi.fn() as unknown as AddTenantHandler;
    const controller = createAddTenantController({ addTenantHandler });
    const req = makeRequest({ slug, name: "Ada Workspace" }, "user-1" as UserId);
    const res = makeResponse();

    await controller(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ error: "ValidationFailed" }));
    expect(addTenantHandler).not.toHaveBeenCalled();
  });

  it("rejects an invalid create tenant contract", async () => {
    const addTenantHandler = vi.fn() as unknown as AddTenantHandler;
    const controller = createAddTenantController({ addTenantHandler });
    const req = makeRequest({ slug: "UPPERCASE", name: " " }, "user-1" as UserId);
    const res = makeResponse();

    await controller(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ error: "ValidationFailed" }));
    expect(addTenantHandler).not.toHaveBeenCalled();
  });

  it("rejects a request without an authenticated user", async () => {
    const addTenantHandler = vi.fn() as unknown as AddTenantHandler;
    const controller = createAddTenantController({ addTenantHandler });
    const req = makeRequest({ slug: "ada-workspace", name: "Ada Workspace" });
    const res = makeResponse();

    await controller(req, res);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(addTenantHandler).not.toHaveBeenCalled();
  });

  it("passes the authenticated user and validated request to the handler", async () => {
    const addTenantHandler = vi.fn(() => okAsync(undefined)) as unknown as AddTenantHandler;
    const controller = createAddTenantController({ addTenantHandler });
    const userId = "user-1" as UserId;
    const req = makeRequest({ slug: "ada-workspace", name: " Ada Workspace " }, userId);
    const res = makeResponse();

    await controller(req, res);

    expect(addTenantHandler).toHaveBeenCalledWith(userId, { slug: "ada-workspace", name: "Ada Workspace" });
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith({ message: "Tenant created" });
  });

  it("maps domain errors to conflict and forbidden responses", async () => {
    const addTenantHandler = vi
      .fn()
      .mockReturnValueOnce(errAsync(createTenantSlugAlreadyExistsError("ada-workspace")))
      .mockReturnValueOnce(errAsync(createTenantLimitReachedError("user-1", 1))) as unknown as AddTenantHandler;
    const controller = createAddTenantController({ addTenantHandler });
    const req = makeRequest({ slug: "ada-workspace", name: "Ada Workspace" }, "user-1" as UserId);
    const res = makeResponse();

    await controller(req, res);
    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith({ error: "Tenant with slug ada-workspace already exists." });

    res.status = vi.fn().mockReturnValue(res);
    res.json = vi.fn();
    await controller(req, res);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({ error: "User with id user-1 has reached the limit of 1 tenants." });
  });

  it("maps database failures to an internal server error", async () => {
    const addTenantHandler = vi
      .fn(() => errAsync(createDatabaseError(new Error("database unavailable")))) as unknown as AddTenantHandler;
    const controller = createAddTenantController({ addTenantHandler });
    const req = makeRequest({ slug: "ada-workspace", name: "Ada Workspace" }, "user-1" as UserId);
    const res = makeResponse();

    await controller(req, res);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ error: "Internal server error." });
  });
});
