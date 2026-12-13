import { render } from "preact";
import { boot } from "./data/store";
import { App } from "./ui/App";
import "./styles/app.css";

render(<App />, document.getElementById("app")!);
void boot();
