import {createClient, createDriver, createGarage, createOwner, createVehicle,
  fetchClients, fetchDrivers, fetchGarages, fetchOwners, fetchVehicles} from '@/lib/api';

export const modules = {driver:'drivers', owner:'owners', client:'clients', garage:'maintenance', vehicle:'vehicles'};
export type Entity = keyof typeof modules;
export type Created = {
  entity: Entity; id: string; name: string; registration: string; ownerId: string;
  phone: string; model: string; status: string; clientType?: string;
};
export const normalize = (s: string) => s.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
const compact = (s: string) => normalize(s).replace(/[\s-]/g,'');
const list = {driver:fetchDrivers, owner:fetchOwners, client:fetchClients, garage:fetchGarages, vehicle:fetchVehicles};
const create = {driver:createDriver, owner:createOwner, client:createClient, garage:createGarage, vehicle:createVehicle};

export async function saveEntity(entity: Entity, form: FormData): Promise<Created> {
  const field = (key: string) => String(form.get(key) ?? '').trim();
  const name = field('name'), phone = field('phone'), ownerId = field('owner_id');
  const registration = field('registration'), model = field('model');
  if (entity === 'vehicle') {
    if (!registration || !model || !field('brand') || !field('color') || !field('category') || !Number(ownerId))
      throw new Error('Complete the vehicle details and select its owner.');
  } else if (!name || !/^\+?[\d ()-]+$/.test(phone) || !/^\d{7,15}$/.test(phone.replace(/\D/g,''))) {
    throw new Error('Enter a name and valid phone number.');
  }
  if (entity === 'driver' && !field('license_no')) throw new Error('Enter the licence number.');
  if (entity === 'client' && !field('contact_person')) throw new Error('Enter the contact person.');

  // The existing API resolves workspace 1 to the active membership and scopes reads by branch.
  const rows = await list[entity](1);
  if (!Array.isArray(rows)) throw new Error('Unable to check existing records. Please try again.');
  const duplicate = rows.some(row => entity === 'vehicle'
    ? compact(row.registration || row.regNo || '') === compact(registration)
    : normalize(row.name || '') === normalize(name)
      || (row.mobile || row.phone || '').replace(/\D/g,'').slice(-10) === phone.replace(/\D/g,'').slice(-10)
      || (entity === 'driver' && compact(row.licenseNo || row.license_no || '') === compact(field('license_no'))));
  if (duplicate) throw new Error('A matching record already exists. Select it from the list or check the details.');
  const payload = Object.fromEntries(Array.from(form.keys(), k => [k, field(k)]));
  const data = entity === 'vehicle' ? {...payload, owner_id:Number(ownerId), year:Number(field('year'))}
    : entity === 'garage' ? {name, mobile:phone, email:field('email'), garage_type:field('garage_type'), contact_person:field('contact_person')}
    : payload;
  const result = await create[entity](1, data);
  if (!result?.success || !/^[1-9]\d*$/.test(String(result.id))) throw new Error('Could not confirm the new record. Refresh the list before retrying.');
  return {entity, id:String(result.id), name:result.name || name, registration:result.registration || registration,
    clientType:field('client_type'), ownerId, phone, model, status:entity === 'vehicle' ? 'Available' : 'Active'};
}
