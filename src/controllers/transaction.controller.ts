

import { TransactionService } from '@/services/transaction.service';

export class TransactionController {
  private transactionService: TransactionService;

  constructor() {
    this.transactionService = new TransactionService();
  }

  getUserTransactions = async (req: Request, res: Response): Promise<Response> => {
    const userId = req.user!.userId;
    const pagination = PaginationUtil.parseParams(req.query);
    const result = await this.transactionService.getUserTransactions(userId, pagination);
    return ResponseUtil.paginated(res, result.data, result.meta.page, result.meta.perPage, result.meta.total);
  };

  getTransactionSummary = async (req: Request, res: Response): Promise<Response> => {
    const userId = req.user!.userId;
    const summary = await this.transactionService.getTransactionSummary(userId);
    return ResponseUtil.success(res, summary);
  };

  getTransactionById = async (req: Request, res: Response): Promise<Response> => {
    const { id } = req.params;
    const userId = req.user!.userId;
    const transaction = await this.transactionService.getTransactionById(id, userId);
    return ResponseUtil.success(res, transaction);
  };

  verifyPayment = async (req: Request, res: Response): Promise<Response> => {
    const userId = req.user!.userId;
    const { transactionId, gateway } = req.body;
    const result = await this.transactionService.verifyPayment(transactionId, gateway, userId);
    return ResponseUtil.success(res, result, 'Payment verified');
  };
}
