import expect from "expect";
import { describe, it } from "mocha";
import { withOriginalImageAddresses } from "./original-image-addresses";

describe("withOriginalImageAddresses", () => {
  it("replaces a shrunken copy with the full-size photo it was made from", () => {
    expect(withOriginalImageAddresses(`<img src="/images/259x238xSpring,P20Walk,P202.jpg.pagespeed.ic.Rgc8B52FLI.jpg">`)).toBe(`<img src="/images/Spring%20Walk%202.jpg">`);
    expect(withOriginalImageAddresses(`<img src="/images/xTeam.png.pagespeed.ic._tfpUo4lEy.jpg">`)).toBe(`<img src="/images/Team.png">`);
    expect(withOriginalImageAddresses(`<img src="/images/Hills.jpg.pagespeed.ce.tiBDy5qexW.jpg">`)).toBe(`<img src="/images/Hills.jpg">`);
  });

  it("restores the query of a photo served by a gallery", () => {
    expect(withOriginalImageAddresses("/helpers/ximage.php,qwidth=512,afolder=Pathwork,afile=one.jpeg.pagespeed.ic.9bS8IhVCni.jpg")).toBe("/helpers/image.php?width=512&folder=Pathwork&file=one.jpeg");
  });

  it("leaves ordinary photos and combined stylesheets alone", () => {
    const html = `<img src="/images/500x375xmarks.jpg"><link href="/A.css,,_site.css,Mcc.abc.css.pagespeed.cf.def.css">`;
    expect(withOriginalImageAddresses(html)).toBe(html);
  });
});
