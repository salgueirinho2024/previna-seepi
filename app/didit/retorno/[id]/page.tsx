import {ReturnDidit} from "@/components/Didit";
export const metadata={robots:{index:false,follow:false},referrer:"no-referrer" as const};
export default async function ReturnPage({params}:{params:Promise<{id:string}>}){
 return <ReturnDidit id={(await params).id}/>;
}
