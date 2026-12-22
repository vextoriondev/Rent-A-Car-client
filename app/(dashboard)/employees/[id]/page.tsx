import {Profile} from '@/components/features/office/profile';

export default async function Page({params}:{params:Promise<{id:string}>}) {
  return <Profile kind="employee" id={(await params).id}/>;
}
