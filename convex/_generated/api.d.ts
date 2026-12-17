/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as calls from "../calls.js";
import type * as clips from "../clips.js";
import type * as contributors from "../contributors.js";
import type * as editor from "../editor.js";
import type * as films from "../films.js";
import type * as hedraNode from "../hedraNode.js";
import type * as http from "../http.js";
import type * as lib_authz from "../lib/authz.js";
import type * as lib_filmPlan from "../lib/filmPlan.js";
import type * as lib_hedra from "../lib/hedra.js";
import type * as lib_optOut from "../lib/optOut.js";
import type * as lib_phone from "../lib/phone.js";
import type * as lib_quietHours from "../lib/quietHours.js";
import type * as lib_supermemory from "../lib/supermemory.js";
import type * as lib_treg from "../lib/treg.js";
import type * as lib_validation from "../lib/validation.js";
import type * as memories from "../memories.js";
import type * as renders from "../renders.js";
import type * as scenes from "../scenes.js";
import type * as workflows from "../workflows.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  calls: typeof calls;
  clips: typeof clips;
  contributors: typeof contributors;
  editor: typeof editor;
  films: typeof films;
  hedraNode: typeof hedraNode;
  http: typeof http;
  "lib/authz": typeof lib_authz;
  "lib/filmPlan": typeof lib_filmPlan;
  "lib/hedra": typeof lib_hedra;
  "lib/optOut": typeof lib_optOut;
  "lib/phone": typeof lib_phone;
  "lib/quietHours": typeof lib_quietHours;
  "lib/supermemory": typeof lib_supermemory;
  "lib/treg": typeof lib_treg;
  "lib/validation": typeof lib_validation;
  memories: typeof memories;
  renders: typeof renders;
  scenes: typeof scenes;
  workflows: typeof workflows;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
  workflow: import("@convex-dev/workflow/_generated/component.js").ComponentApi<"workflow">;
};
