// hls.js ships the light build (no subtitles / alt-audio / EME) under "hls.js/light" without its own typings: same API as the full build.
declare module "hls.js/light" {
  import Hls from "hls.js";
  export default Hls;
}
