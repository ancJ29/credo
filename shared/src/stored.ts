import { z } from 'zod';

/** What `storedOf` reads of a schema's definition, which zod types as a union of every kind. */
type Def = {
  type: string;
  shape?: Record<string, z.ZodType>;
  element?: z.ZodType;
  innerType?: z.ZodType;
  options?: z.ZodType[];
  discriminator?: string;
  in?: z.ZodType;
  out?: z.ZodType;
  valueType?: z.ZodType;
  defaultValue?: unknown;
};
const defOf = (schema: z.ZodType) => schema._zod.def as unknown as Def;

/** The readings a schema was given by hand: a check no definition says how to loosen (`z.custom`). */
const named = new WeakMap<z.ZodType, z.ZodType>();
/** The readings derived, kept so that a schema is derived once. */
const derived = new WeakMap<z.ZodType, z.ZodType>();

/** Names the stored reading of a schema `storedOf` cannot derive. Returns the schema itself. */
export function storedAs<T extends z.ZodType>(schema: T, reading: z.ZodType): T {
  named.set(schema, reading);
  return schema;
}

function derive(schema: z.ZodType): z.ZodType {
  const def = defOf(schema);
  switch (def.type) {
    case 'object':
      return z.looseObject(
        Object.fromEntries(
          Object.entries(def.shape as Record<string, z.ZodType>).map(([key, field]) => [
            key,
            storedOf(field),
          ]),
        ),
      );
    case 'array':
      return z.array(storedOf(def.element as z.ZodType));
    case 'record':
      return z.record(z.string(), storedOf(def.valueType as z.ZodType));
    case 'union': {
      const options = (def.options as z.ZodType[]).map((option) => storedOf(option)) as [
        z.ZodType,
        ...z.ZodType[],
      ];
      return def.discriminator === undefined
        ? z.union(options)
        : z.discriminatedUnion(def.discriminator, options as never);
    }
    case 'optional':
      return storedOf(def.innerType as z.ZodType).optional();
    case 'nullable':
      return storedOf(def.innerType as z.ZodType).nullable();
    case 'default':
      return storedOf(def.innerType as z.ZodType).default(def.defaultValue as never);
    case 'pipe':
      return z.pipe(storedOf(def.in as z.ZodType), storedOf(def.out as z.ZodType));
    case 'string':
    case 'enum':
      return z.string();
    case 'number':
      return z.number();
    case 'custom':
      return z.unknown();
    default:
      return schema;
  }
}

/**
 * What a schema of ours reads when it is read back from the store, from a copy a browser kept or from
 * an answer: the same shape, so that a field missing or of another type is still a fault, but a field it
 * does not know is kept at every depth, and no limit, pattern, refinement or closed list of words is
 * checked again. Defaults are kept. The strict schema stays the one a person's request is read by; this
 * is derived from it, so there is no second set to keep in step. The type is the strict schema's.
 */
export function storedOf<T extends z.ZodType>(schema: T): T {
  const found = named.get(schema) ?? derived.get(schema);
  if (found) return found as T;
  const made = derive(schema);
  derived.set(schema, made);
  return made as T;
}

/** A schema of ours whose output is `T`, for a caller that holds no `zod` of its own. */
export type SchemaOf<T> = z.ZodType<T>;
