export abstract class ExperimentCompareDetailsBase {
  public buildExperimentTree(experiment: any, baseExperiment: any, mergedExperiment: any, param: boolean) {
    return {
      artifacts: this.buildSectionTree(experiment, 'artifacts', mergedExperiment),
      execution: this.buildSectionTree(experiment, 'execution', mergedExperiment),
      configuration: this.buildSectionTree(experiment, 'configuration', mergedExperiment),
      info: this.buildSectionTree(experiment, 'info', mergedExperiment),
    };
  }


  abstract buildCompareTree(experiments: any, hasDataFeature?: boolean): unknown;
  abstract buildSectionTree(experiment: any, execution1: string, mergedExperiment: any): unknown;
}
