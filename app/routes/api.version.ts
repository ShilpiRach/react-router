import { version as reactVersion } from "react";

import pkg from "../../package.json";

export function loader() {
  return Response.json(
    {
      app: "react-router",
      framework: "react-router",
      frameworkVersion: pkg.dependencies["react-router"],
      react: reactVersion,
      node: process.version,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
