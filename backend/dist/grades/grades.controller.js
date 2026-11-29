"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.GradesController = exports.SaveGradesDto = exports.ListEvalQuery = exports.EvalDto = void 0;
const common_1 = require("@nestjs/common");
const class_transformer_1 = require("class-transformer");
const client_1 = require("@prisma/client");
const class_validator_1 = require("class-validator");
const decorators_1 = require("../common/decorators");
const grades_service_1 = require("./grades.service");
class EvalDto {
}
exports.EvalDto = EvalDto;
__decorate([
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], EvalDto.prototype, "classId", void 0);
__decorate([
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], EvalDto.prototype, "subjectId", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsNotEmpty)(),
    __metadata("design:type", String)
], EvalDto.prototype, "title", void 0);
__decorate([
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], EvalDto.prototype, "date", void 0);
__decorate([
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(3),
    __metadata("design:type", Number)
], EvalDto.prototype, "term", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.IsPositive)(),
    __metadata("design:type", Number)
], EvalDto.prototype, "maxScore", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsNotEmpty)(),
    __metadata("design:type", String)
], EvalDto.prototype, "schoolYear", void 0);
class ListEvalQuery {
}
exports.ListEvalQuery = ListEvalQuery;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], ListEvalQuery.prototype, "classId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(3),
    __metadata("design:type", Number)
], ListEvalQuery.prototype, "term", void 0);
class GradeItem {
}
__decorate([
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], GradeItem.prototype, "studentId", void 0);
__decorate([
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], GradeItem.prototype, "score", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], GradeItem.prototype, "comment", void 0);
class SaveGradesDto {
}
exports.SaveGradesDto = SaveGradesDto;
__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMinSize)(1),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => GradeItem),
    __metadata("design:type", Array)
], SaveGradesDto.prototype, "grades", void 0);
class BulletinQuery {
}
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(3),
    __metadata("design:type", Number)
], BulletinQuery.prototype, "term", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsNotEmpty)(),
    __metadata("design:type", String)
], BulletinQuery.prototype, "year", void 0);
const TEACHING = [client_1.Role.ADMIN, client_1.Role.TEACHER];
let GradesController = class GradesController {
    constructor(g) {
        this.g = g;
    }
    createEval(u, dto) { return this.g.createEval(u, dto); }
    listEval(u, q) { return this.g.listEval(u, q); }
    grades(u, id) { return this.g.gradesOf(u, id); }
    save(u, id, dto) { return this.g.saveGrades(u, id, dto); }
    remove(u, id) { return this.g.removeEval(u, id); }
    bulletin(u, id, q) {
        return this.g.bulletin(u, id, q.term, q.year);
    }
    async bulletinPdf(u, id, q, res) {
        const buf = await this.g.bulletinPdf(u, id, q.term, q.year);
        res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="bulletin-${id}-T${q.term}.pdf"` }).send(buf);
    }
};
exports.GradesController = GradesController;
__decorate([
    (0, decorators_1.Roles)(...TEACHING),
    (0, common_1.Post)('evaluations'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, EvalDto]),
    __metadata("design:returntype", void 0)
], GradesController.prototype, "createEval", null);
__decorate([
    (0, decorators_1.Roles)(...TEACHING),
    (0, common_1.Get)('evaluations'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, ListEvalQuery]),
    __metadata("design:returntype", void 0)
], GradesController.prototype, "listEval", null);
__decorate([
    (0, decorators_1.Roles)(...TEACHING),
    (0, common_1.Get)('evaluations/:id/grades'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], GradesController.prototype, "grades", null);
__decorate([
    (0, decorators_1.Roles)(...TEACHING),
    (0, common_1.Put)('evaluations/:id/grades'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, SaveGradesDto]),
    __metadata("design:returntype", void 0)
], GradesController.prototype, "save", null);
__decorate([
    (0, decorators_1.Roles)(...TEACHING),
    (0, common_1.Delete)('evaluations/:id'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], GradesController.prototype, "remove", null);
__decorate([
    (0, common_1.Get)('students/:id/bulletin'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, BulletinQuery]),
    __metadata("design:returntype", void 0)
], GradesController.prototype, "bulletin", null);
__decorate([
    (0, common_1.Get)('students/:id/bulletin.pdf'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Query)()),
    __param(3, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, BulletinQuery, Object]),
    __metadata("design:returntype", Promise)
], GradesController.prototype, "bulletinPdf", null);
exports.GradesController = GradesController = __decorate([
    (0, common_1.Controller)(),
    __metadata("design:paramtypes", [grades_service_1.GradesService])
], GradesController);
//# sourceMappingURL=grades.controller.js.map