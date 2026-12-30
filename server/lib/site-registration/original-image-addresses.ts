const OPTIMISED_IMAGE = /([^/"'\s(]+)\.pagespeed\.(ic|ce)\.[\w-]+\.(?:jpe?g|png|gif|webp)/gi;
const RESIZED_PREFIX = /^(?:\d+x\d+)?x/;
const ESCAPED_CHARACTERS: Record<string, string> = {",q": "?", ",a": "&", ",_": "/", ",,": ",", ",P": "%"};

export function withOriginalImageAddresses(html: string): string {
  return html.replace(OPTIMISED_IMAGE, (address, name, kind) => {
    const original = kind.toLowerCase() === "ic" ? name.replace(RESIZED_PREFIX, "") : name;
    return original.replace(/,[qa_,P]/g, (escaped: string) => ESCAPED_CHARACTERS[escaped]);
  });
}
