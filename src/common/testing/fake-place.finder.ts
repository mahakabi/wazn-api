import { type PlaceFinder, type PlaceMatch, type PlacePhoto } from '../domain/place-finder';

export class FakePlaceFinder implements PlaceFinder {
  enabled = true;
  readonly queries: string[] = [];
  match: PlaceMatch | null = {
    placeId: 'place_test_1',
    name: 'Test Gym',
    address: 'King Fahd Rd, Al Olaya, Riyadh',
    district: 'Al Olaya',
    lat: 24.6911,
    lng: 46.6853,
    website: null,
  };
  photoList: PlacePhoto[] = [
    { url: 'https://photos.example/1.jpg', attribution: 'A. Visitor', attributionUrl: null },
  ];

  find(query: string): Promise<PlaceMatch | null> {
    this.queries.push(query);
    return Promise.resolve(this.match);
  }

  photos(): Promise<PlacePhoto[]> {
    return Promise.resolve(this.photoList);
  }
}
