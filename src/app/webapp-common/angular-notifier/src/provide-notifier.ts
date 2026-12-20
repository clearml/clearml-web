import {EnvironmentProviders, makeEnvironmentProviders, Provider} from '@angular/core';

import {NotifierConfig, NotifierOptions} from './models/notifier-config.model';
import {NotifierAnimationService} from './services/notifier-animation.service';
import {NotifierQueueService} from './services/notifier-queue.service';
import {NotifierConfigToken, NotifierService} from './services/notifier.service';

/**
 * Register the notifier — add it to an `ApplicationConfig` (or route) `providers` array.
 *
 * @example
 * providers: [ provideNotifier({ theme: 'material' }) ]
 */
export function provideNotifier(options: NotifierOptions = {}): EnvironmentProviders {
  const providers: Provider[] = [
    NotifierAnimationService,
    NotifierService,
    NotifierQueueService,
    {provide: NotifierConfigToken, useValue: new NotifierConfig(options)},
  ];
  return makeEnvironmentProviders(providers);
}
