import {ConfigurationItem} from '~/business-logic/model/tasks/configurationItem';
import {ITask} from '~/business-logic/model/al-task';

export abstract class ExperimentDetailsReverterServiceBase {
  public experimentReverter;

  constructor(experimentReverter: any) {
    this.experimentReverter = experimentReverter;
  }


  revertExperiments(experimentIds: string[], experiments: ITask[]) {
    // map the experiment ids to keep the user order.
    return experimentIds.map(id => {
      const exp = experiments.find(ex => ex.id === id);
      return {
        id: exp.id,
        name: exp.name,
        status: exp.status,
        last_iteration: exp.last_iteration,
        last_update: exp.last_update,
        project: exp.project,
        completed: exp.completed,
        tags: exp.tags,
        execution: this.revertExecution(exp),
        artifacts: this.revertArtifacts(exp),
        configuration: this.revertconfiguration(exp.configuration),
        info: this.revertInfo(exp)
      };
    });
  }

  protected sortObjectByKey(obj: any) {
    const orderedLabels: Record<string, unknown> = {};
    Object.keys(obj).sort().forEach((key) => {
      orderedLabels[key] = typeof obj[key] === 'string' ? obj[key] : this.sortObjectByKey(obj[key]);
    });

    return orderedLabels;
  }

  private revertconfiguration(configuration: Record<string, ConfigurationItem>) {
    if (!configuration) {
      return {};
    }
    return Object.entries(configuration).reduce((acc: Record<string, ConfigurationItem>, [key, value]) => {
      if (key === 'design' && value.type === 'legacy') {
        acc['General'] = value;
      } else {
        acc[key] = value;
      }
      return acc;
    }, {} as Record<string, ConfigurationItem>);
  }

  abstract revertArtifacts(exp: ITask): any;

  abstract revertExecution(exp: ITask): any;

  abstract revertInfo(exp: ITask): any;
}
