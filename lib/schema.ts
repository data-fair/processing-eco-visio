export const datasetSchema = [
  { key: 'site_id', type: 'string', title: 'Identifiant du site', 'x-refersTo': 'http://schema.org/identifier' },
  { key: 'counter_id', type: 'string', title: 'Identifiant du compteur', 'x-refersTo': 'http://schema.org/identifier' },
  {
    key: 'site_name',
    type: 'string',
    title: 'Nom du site',
    'x-refersTo': 'http://www.w3.org/2000/01/rdf-schema#label',
    'x-concept': { id: 'label', title: 'Libellé', primary: true }
  },
  {
    key: 'date',
    type: 'string',
    format: 'date-time',
    title: 'Date',
    'x-refersTo': 'http://schema.org/Date',
    'x-concept': { id: 'date', title: "Date d'évènement", primary: true }
  },
  { key: 'count', type: 'number', title: 'Comptage' },
  { key: 'travel_mode', type: 'string', title: 'Mode de déplacement' },
  { key: 'direction', type: 'string', title: 'Sens' },
  {
    key: 'latitude',
    type: 'number',
    title: 'Latitude',
    'x-refersTo': 'http://schema.org/latitude',
    'x-concept': { id: 'latitude', title: 'Latitude', primary: true }
  },
  {
    key: 'longitude',
    type: 'number',
    title: 'Longitude',
    'x-refersTo': 'http://schema.org/longitude',
    'x-concept': { id: 'longitude', title: 'Longitude', primary: true }
  }
]
