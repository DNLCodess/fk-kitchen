type Schema = Record<string, unknown>;

// Characters that must not appear raw inside a <script> element, mapped to the
// unicode escape that parses back to the same character. U+2028/U+2029 are the
// line/paragraph separators, which are invalid raw in a script body.
const ESCAPES: Record<number, string> = {
  0x3c: '\\u003c', // <
  0x3e: '\\u003e', // >
  0x26: '\\u0026', // &
  0x2028: '\\u2028',
  0x2029: '\\u2029',
};

// Built from a string of escape sequences so no raw U+2028/U+2029 appears in source.
const UNSAFE = new RegExp('[<>&\\u2028\\u2029]', 'g');

/**
 * Renders one `<script type="application/ld+json">` with the schema serialized
 * safely, so a value containing `</script>` can't break out of the element, yet
 * the payload still parses as valid JSON (spec FR-39).
 */
export function JsonLd({ data }: { data: Schema | Schema[] }) {
  const json = JSON.stringify(data).replace(UNSAFE, (c) => ESCAPES[c.codePointAt(0)!]);
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}
