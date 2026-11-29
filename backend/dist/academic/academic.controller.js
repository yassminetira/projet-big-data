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
exports.AcademicController = exports.AssignDto = exports.UpdateSubjectDto = exports.SubjectDto = exports.UpdateClassDto = exports.ClassDto = void 0;
const common_1 = require("@nestjs/common");
const mapped_types_1 = require("@nestjs/mapped-types");
const client_1 = require("@prisma/client");
const class_validator_1 = require("class-validator");
const decorators_1 = require("../common/decorators");
const academic_service_1 = require("./academic.service");
class ClassDto {
}
exports.ClassDto = ClassDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsNotEmpty)(),
    __metadata("design:type", String)
], ClassDto.prototype, "level", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsNotEmpty)(),
    __metadata("design:type", String)
], ClassDto.prototype, "section", void 0);
__decorate([
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], ClassDto.prototype, "capacity", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsNotEmpty)(),
    __metadata("design:type", String)
], ClassDto.prototype, "schoolYear", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], ClassDto.prototype, "titularId", void 0);
class UpdateClassDto extends (0, mapped_types_1.PartialType)(ClassDto) {
}
exports.UpdateClassDto = UpdateClassDto;
class SubjectDto {
}
exports.SubjectDto = SubjectDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsNotEmpty)(),
    __metadata("design:type", String)
], SubjectDto.prototype, "name", void 0);
__decorate([
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0.1),
    __metadata("design:type", Number)
], SubjectDto.prototype, "coefficient", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsNotEmpty)(),
    __metadata("design:type", String)
], SubjectDto.prototype, "level", void 0);
class UpdateSubjectDto extends (0, mapped_types_1.PartialType)(SubjectDto) {
}
exports.UpdateSubjectDto = UpdateSubjectDto;
class AssignDto {
}
exports.AssignDto = AssignDto;
__decorate([
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], AssignDto.prototype, "teacherId", void 0);
__decorate([
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], AssignDto.prototype, "subjectId", void 0);
const STAFF = [client_1.Role.ADMIN, client_1.Role.TEACHER, client_1.Role.ACCOUNTANT];
let AcademicController = class AcademicController {
    constructor(s) {
        this.s = s;
    }
    classes(u) { return this.s.classes(u); }
    createClass(u, dto) { return this.s.createClass(u, dto); }
    updateClass(u, id, dto) { return this.s.updateClass(u, id, dto); }
    removeClass(u, id) { return this.s.removeClass(u, id); }
    subjects() { return this.s.subjects(); }
    createSubject(u, dto) { return this.s.createSubject(u, dto); }
    updateSubject(u, id, dto) { return this.s.updateSubject(u, id, dto); }
    removeSubject(u, id) { return this.s.removeSubject(u, id); }
    assignments(id) { return this.s.assignments(id); }
    assign(u, id, dto) { return this.s.assign(u, id, dto); }
    removeAssignment(u, id) { return this.s.removeAssignment(u, id); }
};
exports.AcademicController = AcademicController;
__decorate([
    (0, decorators_1.Roles)(...STAFF),
    (0, common_1.Get)('classes'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], AcademicController.prototype, "classes", null);
__decorate([
    (0, decorators_1.Roles)(client_1.Role.ADMIN),
    (0, common_1.Post)('classes'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, ClassDto]),
    __metadata("design:returntype", void 0)
], AcademicController.prototype, "createClass", null);
__decorate([
    (0, decorators_1.Roles)(client_1.Role.ADMIN),
    (0, common_1.Patch)('classes/:id'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, UpdateClassDto]),
    __metadata("design:returntype", void 0)
], AcademicController.prototype, "updateClass", null);
__decorate([
    (0, decorators_1.Roles)(client_1.Role.ADMIN),
    (0, common_1.Delete)('classes/:id'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], AcademicController.prototype, "removeClass", null);
__decorate([
    (0, decorators_1.Roles)(...STAFF),
    (0, common_1.Get)('subjects'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AcademicController.prototype, "subjects", null);
__decorate([
    (0, decorators_1.Roles)(client_1.Role.ADMIN),
    (0, common_1.Post)('subjects'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, SubjectDto]),
    __metadata("design:returntype", void 0)
], AcademicController.prototype, "createSubject", null);
__decorate([
    (0, decorators_1.Roles)(client_1.Role.ADMIN),
    (0, common_1.Patch)('subjects/:id'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, UpdateSubjectDto]),
    __metadata("design:returntype", void 0)
], AcademicController.prototype, "updateSubject", null);
__decorate([
    (0, decorators_1.Roles)(client_1.Role.ADMIN),
    (0, common_1.Delete)('subjects/:id'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], AcademicController.prototype, "removeSubject", null);
__decorate([
    (0, decorators_1.Roles)(client_1.Role.ADMIN, client_1.Role.TEACHER),
    (0, common_1.Get)('classes/:id/assignments'),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], AcademicController.prototype, "assignments", null);
__decorate([
    (0, decorators_1.Roles)(client_1.Role.ADMIN),
    (0, common_1.Post)('classes/:id/assignments'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, AssignDto]),
    __metadata("design:returntype", void 0)
], AcademicController.prototype, "assign", null);
__decorate([
    (0, decorators_1.Roles)(client_1.Role.ADMIN),
    (0, common_1.Delete)('assignments/:id'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], AcademicController.prototype, "removeAssignment", null);
exports.AcademicController = AcademicController = __decorate([
    (0, common_1.Controller)(),
    __metadata("design:paramtypes", [academic_service_1.AcademicService])
], AcademicController);
//# sourceMappingURL=academic.controller.js.map