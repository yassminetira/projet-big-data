"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runAsSystem = exports.tenantStorage = void 0;
const async_hooks_1 = require("async_hooks");
exports.tenantStorage = new async_hooks_1.AsyncLocalStorage();
const runAsSystem = (fn) => exports.tenantStorage.run({ schoolId: null, bypass: true }, async () => await fn());
exports.runAsSystem = runAsSystem;
//# sourceMappingURL=tenant-context.js.map