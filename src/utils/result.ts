import omit from 'lodash/omit';
export class Result {
  static success(data: any = null, message: string = '成功') {
    // 过滤掉密码字段 或脱敏处理
    const saveData = omit(data, ['password']);
    return {
      code: 200,
      success: true,
      message,
      data: saveData,
    };
  }

  static error(code: number | string = 500, message: string = '失败') {
    return {
      code,
      success: false,
      message,
    };
  }
}
