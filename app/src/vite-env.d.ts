/// <reference types="vite/client" />

declare module "*.bin?url&inline" {
  const dataUrl: string;
  export default dataUrl;
}
