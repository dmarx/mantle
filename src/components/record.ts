// src/components/record.ts
// What a record calls its fields and relations, for types.ts: any name, where no record is at hand. The build checks a
// site's copies of mantle's pages against a file like this one that it makes of the record (scripts/check-templates.mjs).

/** A field or a relation of the record, by its name in luria.yaml. */
export type RecordName = string;
/** An entry's fields by their names. One it has no value for isn't there. */
export interface FieldValues { [name: string]: any }
