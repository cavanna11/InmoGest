import 'server-only';
import { translateDbError } from '@inmogest/shared';
import { appOrigin } from '@/lib/request.ts';
import { createClient } from '@/lib/supabase/server.ts';
import { priceLabel } from '@/modules/properties/format.ts';
import { publicImageUrl } from '@/modules/properties/images.ts';
import { organizationSlug } from '@/modules/properties/queries.ts';
import { propertyMessage } from './labels.ts';

/** CU-08: manda la ficha (hasta 3 fotos y el link público) a un contacto, abriendo su conversación si hace falta. */
export async function queuePropertySend(
  organizationId: string,
  contactId: string,
  propertyId: string,
  greeting?: (fullName: string) => string,
): Promise<{ conversationId: string } | { error: string }> {
  const supabase = await createClient();
  const [{ data: property }, { data: contact }, slug] = await Promise.all([
    supabase
      .from('properties')
      .select('title, slug, price, currency, neighborhood, city, property_images(storage_path, position)')
      .eq('organization_id', organizationId)
      .eq('id', propertyId)
      .order('position', { referencedTable: 'property_images', ascending: true })
      .maybeSingle(),
    supabase.from('contacts').select('full_name').eq('organization_id', organizationId).eq('id', contactId).maybeSingle(),
    organizationSlug(organizationId),
  ]);
  if (!property || !slug) return { error: 'No se encontró la propiedad.' };
  if (!contact) return { error: 'No se encontró el contacto.' };

  const { data: conversationId, error: startError } = await supabase.rpc('start_whatsapp_conversation', { p_contact_id: contactId });
  if (startError || !conversationId) return { error: startError ? translateDbError(startError).error.message : 'No se pudo abrir la conversación.' };

  const location = [property.neighborhood, property.city].filter(Boolean).join(', ');
  const text = propertyMessage({
    title: property.title,
    price: property.price === null ? null : priceLabel(property.price, property.currency),
    location: location || null,
    url: `${await appOrigin()}/p/${slug}/${property.slug}`,
  });
  const { error } = await supabase.rpc('send_property_whatsapp', {
    p_conversation_id: conversationId,
    p_property_id: propertyId,
    p_text: greeting ? `${greeting(contact.full_name)}\n\n${text}` : text,
    p_photo_urls: property.property_images.slice(0, 3).map((image) => publicImageUrl(image.storage_path)),
  });
  if (error) return { error: translateDbError(error).error.message };
  return { conversationId };
}
