import { searchLoop, type SearchRequest } from "./searchLoop";

const handle = searchLoop((report) => postMessage(report));

addEventListener("message", (event: MessageEvent<SearchRequest>) =>
  handle(event.data)
);
