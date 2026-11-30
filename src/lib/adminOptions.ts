import { supabase } from '@/lib/supabase';

export interface Option { value: string; label: string }

export async function vehicleCategoryOptions(): Promise<Option[]> {
  const { data } = await supabase.from('vehicle_categories').select('id, name').eq('active', true).order('sort_order');
  return (data ?? []).map((row: { id: string; name: string }) => ({ value: row.id, label: row.name }));
}

export async function vehicleOptions(): Promise<Option[]> {
  const { data } = await supabase.from('vehicles').select('id, name, brand').eq('active', true).order('sort_order');
  return (data ?? []).map((row: { id: string; name: string; brand: string }) => ({
    value: row.id,
    label: [row.brand, row.name].filter(Boolean).join(' ') || row.id,
  }));
}

export async function packageOptions(): Promise<Option[]> {
  const { data } = await supabase.from('packages').select('id, title').eq('active', true).order('sort_order');
  return (data ?? []).map((row: { id: string; title: string }) => ({ value: row.id, label: row.title }));
}

export async function bookingServiceOptions(): Promise<Option[]> {
  const { data } = await supabase
    .from('booking_services')
    .select('code, title')
    .order('sort_order');
  return (data ?? []).map((row: { code: string; title: string }) => ({ value: row.code, label: row.title }));
}
