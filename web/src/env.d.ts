declare const __CONTESTS_MODE__: "demo" | "preview" | "production" | "live";
declare const __CONTESTS_REVISION__: string;

declare namespace App {
  interface Locals {
    catalog?: import("./catalog").Catalog;
  }
}
