declare module "*.css";
declare module "*.svg" {
  const markup: string;
  export default markup;
}

/** As a data: address. */
declare module "*.jpg" {
  const url: string;
  export default url;
}

declare module "*.webp" {
  const url: string;
  export default url;
}
