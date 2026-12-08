const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
const sharedSrcDir = path.resolve(__dirname, "../../packages/shared/src");

const defaultResolveRequest = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  const isFromShared = context.originModulePath.startsWith(sharedSrcDir);
  const isRelativeJs =
    (moduleName.startsWith("./") || moduleName.startsWith("../")) && moduleName.endsWith(".js");

  if (isFromShared && isRelativeJs) {
    const tsModuleName = `${moduleName.slice(0, -3)}.ts`;
    try {
      return context.resolveRequest(context, tsModuleName, platform);
    } catch {
      // Fall back to standard Metro resolution if no matching .ts file exists.
    }
  }

  return defaultResolveRequest
    ? defaultResolveRequest(context, moduleName, platform)
    : context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
