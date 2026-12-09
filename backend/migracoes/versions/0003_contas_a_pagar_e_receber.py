"""contas a pagar e a receber

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-09 09:00:00

Uma transação pode ficar pendente: é uma conta a pagar (ou a receber) que ainda não mexeu no
saldo. Tudo o que já existia continua como pago.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '0003'
down_revision: Union[str, Sequence[str], None] = '0002'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('transacoes', sa.Column('pago', sa.Boolean(), server_default=sa.true(), nullable=False))


def downgrade() -> None:
    with op.batch_alter_table('transacoes') as lote:
        lote.drop_column('pago')
