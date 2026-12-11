import Workspace from "@/workspace/Workspace";
export const metadata = { title: "Recently copied" };
export default function Page() {
  return <Workspace initialCategory="recent" />;
}
