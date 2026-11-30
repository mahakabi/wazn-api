import { Global, Module } from '@nestjs/common';
import { PLACE_FINDER } from '../../domain/place-finder';
import { GooglePlacesFinder } from './google-places.finder';

@Global()
@Module({
  providers: [{ provide: PLACE_FINDER, useClass: GooglePlacesFinder }],
  exports: [PLACE_FINDER],
})
export class PlacesModule {}
