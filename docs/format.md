# Supported contracts

Save either a JSON-RPC tools-list response or an object with a `tools`
array. Use complete lists from the same client configuration and permissions.
If the list is paginated, combine its pages into one object with a `tools`
array first. The CLI rejects a next cursor, partial results, duplicate tool
names and tools that do not declare object input schemas.

The comparator focuses on preservation of requests accepted by baseline
JSON Schema inputs. It handles flat object properties, required fields and a
boolean `additionalProperties` setting. A field can be unconstrained,
forbidden, a string, boolean, null, integer or number, or a finite enum of
strings, booleans, safe integers and null. Changing integer to number widens
the field. Adding a typed property can narrow a formerly open object that
accepted any type for that property.

Changes to nested objects, arrays, references, patterns and other constraints
outside this subset produce a review finding. Changes to output schemas also
require review. Matching schemas establish compatibility at the shape level.
Behavior, permissions, side effects and results still need functional tests.

The [MCP tools specification](https://modelcontextprotocol.io/specification/2026-07-28/server/tools)
documents listing, pagination and the input and output contracts.
