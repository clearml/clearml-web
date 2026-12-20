
import { Injectable, LOCALE_ID, inject } from '@angular/core';
import {TAGS} from '../../tasks/tasks.constants';
import {IModelInfo} from '../../experiments/shared/common-experiment-model.model';
import {ITask} from '~/business-logic/model/al-task';
import {formatDate} from '@angular/common';
import {TIME_FORMAT_STRING} from '@common/constants';
import {NA} from '~/app.constants';
import {DurationPipe} from '@common/shared/pipes/duration.pipe';
import {ModelDetail} from '@common/experiments-compare/shared/experiments-compare-details.model';
import {HoconObject, parseHoconSafe} from '@common/shared/utils/safe-hocon';

// Keys the compare tree can't represent: `dataDictionary` marks the tree's own link leaves, and ',' joins
// the tree's paths
const isUnsupportedDesignKey = (key: string) => key === 'dataDictionary' || key.includes(',');

@Injectable({
  providedIn: 'root'
})
export class ModelDetailsReverterService {
  locale = inject(LOCALE_ID);


  private durationPipe: DurationPipe;

  constructor() {
    const locale = this.locale;

    this.durationPipe = new DurationPipe();
    this.locale = locale;
  }

  revertModels(modelIds: string[], models: IModelInfo[], tasks: ITask[]): ModelDetail[] {
    // map the experiment ids to keep the user order.
    return modelIds.map(id => {
      const model = models.find(ex => ex.id === id);
      return {
        id: model.id,
        name: model.name,
        status: model.ready ? 'Ready' : 'Draft',
        last_update: model.last_update,
        last_iteration: model.last_iteration,
        project: model?.project,
        tags: model.tags,
        general: this.revertGeneral(model),
        labels: this.revertLabels(model),
        metadata: this.revertMetadata(model),
        lineage: this.revertLineage(model, tasks.filter(task => task.models.input.find( input => input.model.id === id))),
      };
    });
  }

  revertModelsDesign(modelIds: string[], models: IModelInfo[]): ModelDetail[] {
    // map the experiment ids to keep the user order.
    return modelIds.map(id => {
      const model = models.find(ex => ex.id === id);
      return {
        id: model.id,
        name: model.name,
        status: model.ready ? 'Ready' : 'Draft',
        last_update: model.last_update,
        last_iteration: model.last_iteration,
        project: model?.project,
        tags: model.tags,
        design: this.revertNetworkDesign(model),
        designTree: this.revertNetworkDesignTree(model),
      };
    });
  }
  public revertGeneral(model: IModelInfo) {
    return {
      'created at': model.created && formatDate(model.created, TIME_FORMAT_STRING, this.locale) || NA,
      'update at': model.last_update && formatDate(model.last_update, TIME_FORMAT_STRING, this.locale) || NA,
      framework: model.framework,
      'model url':{
        dataDictionary: true,
        link: model.uri,
        dataValue: model.uri,
      },
      user: model.user.name || NA,
      archive: model.system_tags.includes(TAGS.HIDDEN) ? 'Yes' : 'No',
      project: model.project?.name || NA,
    };
  }


  // The design as plain rows, shown when any of the compared designs isn't HOCON
  revertNetworkDesign(model: IModelInfo): string[] | Record<string, never> {
    const networkDesign = model?.design?.design || model?.design;
    return typeof networkDesign === 'string' ? networkDesign.split('\n') : {};
  }

  // The design is free text written by any workspace member, so it's parsed only by parseHoconSafe, which
  // never evaluates, resolves or fetches anything in it (DAG-21445). `undefined` means "show the rows"
  revertNetworkDesignTree(model: IModelInfo): HoconObject | undefined {
    const networkDesign = model?.design?.design || model?.design;
    const result = parseHoconSafe(networkDesign, {rejectKey: isUnsupportedDesignKey});
    return result.ok ? result.value : undefined;
  }

  private revertLabels(model: IModelInfo) {
    return model.labels;
  }

  private revertMetadata(model: IModelInfo) {
    return model.metadata;
  }

  private revertLineage(model: IModelInfo, tasks: ITask[]) {
    return {
      ...(model.task && {'created by': `${model.task.name} (${model.task.id})`}),
      'Used by': tasks.reduce((acc, curr) => {
        acc[`hash_${curr.name}${curr.id}`] = `${curr.name} : ${curr.id}`;
        return acc;
      }, {} as Record<string, string>)
    }
  }
}
